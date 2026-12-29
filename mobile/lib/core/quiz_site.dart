import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:url_launcher/url_launcher.dart';
import 'package:shared_preferences/shared_preferences.dart';

typedef DeletionGrant = ({String token, String email});
typedef Student = ({String id, String name, int stars, int level});
typedef Educator = ({String email, String name, String role});
typedef QuizSettings = ({int count, int seconds, int grade});

class SiteError implements Exception {
  const SiteError(
    this.message, {
    this.status,
    this.code,
    this.retryAfterSeconds,
  });
  final String? code;
  final int? retryAfterSeconds;
  final String message;
  final int? status;
}

/// The web pages and JSON routes share one Next.js origin. Never bundle .env.
class QuizSite {
  QuizSite(
    this.client, {
    String baseUrl = const String.fromEnvironment(
      'API_BASE_URL',
      defaultValue: 'https://alpha-kids-quiz.vercel.app',
    ),
  }) : origin = Uri.parse(baseUrl) {
    if (origin.host.isEmpty ||
        origin.userInfo.isNotEmpty ||
        origin.hasQuery ||
        origin.hasFragment ||
        (origin.path.isNotEmpty && origin.path != '/') ||
        !(origin.scheme == 'https' ||
            (kDebugMode && origin.scheme == 'http'))) {
      throw ArgumentError(
        'API_BASE_URL must be a site origin, e.g. https://example.com',
      );
    }
  }

  final http.Client client;
  final Uri origin;
  static const _storage = FlutterSecureStorage(
    iOptions: IOSOptions(
      accessibility: KeychainAccessibility.unlocked_this_device,
    ),
  );
  String get _sessionKey => 'kid_session_${origin.origin}';
  String get _educatorKey => 'educator_session_${origin.origin}';
  String get _adminKey => 'admin_session_${origin.origin}';
  // Adult credentials never survive a restart. Ignore late sign-in responses
  // if the adult has already returned the device to a child.
  String? _adminSession;
  String? _educatorSession;
  int _adultGeneration = 0;
  Educator? educator;
  bool get guest => student?.id == '';
  void playAsGuest() {
    student ??= (id: '', name: 'Guest', stars: 0, level: 1);
  }

  Student? student;
  QuizSettings settings = (count: 10, seconds: 20, grade: 4);

  Uri page(String path, {Map<String, String>? query}) =>
      origin.replace(path: path, queryParameters: query);

  Future<http.Response> _send(
    String path, {
    Map<String, String>? query,
    Map<String, Object?>? data,
    String? method,
    String? deletionToken,
  }) async {
    final request =
        http.Request(
            method ?? (data == null ? 'GET' : 'POST'),
            page(path, query: query),
          )
          ..followRedirects = false
          ..headers.addAll({
            'Accept': 'application/json',
            'Cache-Control': 'no-store',
          });
    if (data != null) {
      request.headers['Content-Type'] = 'application/json';
      request.body = jsonEncode(data);
    }
    if (deletionToken != null && path == '/api/account') {
      request.headers['Authorization'] = 'Bearer $deletionToken';
    }
    final admin = path.startsWith('/api/admin/');
    final generating = path.startsWith('/api/admin/ai/');
    final portal = path.startsWith('/api/educator/');
    final creation =
        (path == '/api/educator/tests' || path == '/api/admin/tests') &&
        data != null;
    final cookie =
        const {
          '/api/auth/profile',
          '/api/auth/email',
          '/api/content-report',
          '/api/questions',
          '/api/account',
          '/api/account/verify',
          '/api/policies',
        }.contains(path)
        ? null
        : admin
        ? _adminSession
        : portal
        ? _educatorSession
        : guest
        ? null
        : await _storage.read(key: _sessionKey);
    if (cookie != null) {
      request.headers['Cookie'] = admin
          ? 'admin_session=$cookie'
          : portal
          ? 'educator_session=$cookie'
          : 'kid_session=$cookie';
    }
    final response = await client
        .send(request)
        .then(http.Response.fromStream)
        .timeout(Duration(seconds: creation || generating ? 180 : 15));
    if (response.statusCode != 200) {
      if (response.statusCode == 401 && cookie != null) {
        if (admin) {
          _adminSession = null;
        } else if (portal) {
          _clearEducator();
        } else {
          await _clear();
        }
      }
      // Only display messages from the local catalog. A gateway can return
      // HTML, provider diagnostics or even a reflected request in the body.
      Map<String, dynamic> problem = {};
      try {
        problem = _json(response);
      } catch (_) {}
      final code = problem['code'];
      final seconds = int.tryParse(
        response.headers['retry-after'] ?? "${problem['retryAfterSeconds']}",
      )?.clamp(1, 86400);
      final wait = seconds == null
          ? 'Try again later.'
          : 'Try again in ${seconds}s.';
      final message = switch (code) {
        'AI_CONFIGURATION' => 'AI generation is not configured. Ask the administrator to set the provider key.',
        'AI_CREDENTIALS' => 'The AI provider rejected its key or permissions. Ask the administrator to check the provider settings.',
        'AI_MODEL' => 'The selected AI model is unavailable. Ask the administrator to check the model.',
        'AI_BILLING' => 'The AI provider has no available credits. Contact the administrator.',
        'AI_TIMEOUT' =>
          'The AI provider timed out. Retry or use the question bank.',
        'AI_UNAVAILABLE' => 'The AI provider is temporarily unavailable. $wait',
        'AI_BUSY' => 'The AI provider has reached its request limit. $wait',
        'AI_REQUEST' =>
          'The AI provider could not accept these generation settings.',
        'AI_INVALID' => 'AI returned incomplete or invalid content. Nothing was saved. Retry generation.',
        'CHECK_EMAIL' => 'Enter a valid email address.',
        'MAIL_UNAVAILABLE' =>
          'Email verification is unavailable. Contact the administrator.',
        'NOT_APPROVED' => 'This email isn’t approved yet. Register or choose an approved account.',
        'GUARDIAN_REVIEW' =>
          'The administrator needs to verify your guardian status.',
        'CONSENT_REQUIRED' => 'Refresh and review the current consent notice.',
        'FAMILY_FULL' => 'A family can have up to ten profiles.',
        'AI_UNSAFE' || 'CONTENT_SAFETY' => 'Please remove private contact details or unsafe content and try again.',
        'REVIEW_CHANGED' => 'This item changed. Refresh and review it again.',
        'RATE_LIMIT' => 'Too many requests. $wait',
        _ => null,
      };
      if (message != null && response.statusCode != 401) {
        throw SiteError(
          message,
          status: response.statusCode,
          code: code as String,
          retryAfterSeconds: seconds,
        );
      }
      throw SiteError(switch (response.statusCode) {
        401 when path.startsWith('/api/account') =>
          'Please verify your email again.',
        401 when path == '/api/auth/profile' => 'Check your profile code and PIN. After five incorrect tries, wait 15 minutes.',
        401 when path == '/api/auth/email' =>
          'The code is incorrect or expired. Request a new code.',
        401 when path == '/api/admin/login' =>
          'Incorrect username or password.',
        401 when admin => 'Admin session expired. Please sign in again.',
        401 => 'Please sign in again.',
        409 when path == '/api/admin/questions' => 'This question is in a test or active daily challenge. Remove it there first.',
        422 when path == '/api/admin/educator-registrations' => 'Review the existing teacher email rule before granting parent access.',
        409 when path == '/api/admin/educator-registrations' =>
          'This request changed. Refresh the list and review it again.',
        409 when path == '/api/admin/topics' =>
          'That topic slug already exists for this grade and subject.',
        409 when admin => 'This access rule already exists.',
        400 when path.startsWith('/api/admin/tests') =>
          'Check the test settings and select 5 to 100 matching questions.',
        400 when path.startsWith('/api/admin/reading-passages') =>
          'Check the passage, video details and all question fields.',
        400 when path == '/api/admin/ai/math' =>
          'Check the difficulty, age, grade and number of questions.',
        400 when admin => 'Check your entries and try again.',
        404 when admin => 'Item unavailable. Refresh the list and try again.',
        429 when path == '/api/admin/login' =>
          'Too many sign-in attempts. Wait a few minutes and try again.',
        502 when generating =>
          'Couldn’t generate a complete set. Try a smaller batch.',
        403 when portal || path == '/api/auth/email' => 'This email isn’t approved yet. Register or choose an approved account.',
        404 when path.contains('/reports/') => 'This report is unavailable.',
        404 when path.startsWith('/api/tests/') =>
          'Test not found. Check the 8-digit code.',
        409 when path.startsWith('/api/tests/') => 'This test is awaiting review or has changed. Check with your teacher.',
        400 when creation => 'Check the test settings. If the bank is short, choose Fill missing with AI.',
        429 when creation => 'Daily AI limit reached. Use the question bank or try a smaller test.',
        502 when creation => 'Couldn’t generate enough questions. Try again or use the question bank.',
        404 when path == '/api/questions' =>
          'This selection is unavailable. Refresh the question bank.',
        404 when path == '/api/quiz/questions' =>
          'No questions yet. Try a different subject or grade.',
        404 when path == '/api/comprehension/passage' =>
          'Story unavailable. Refresh the list or try another grade.',
        400 when path == '/api/daily-challenge/today' =>
          'There aren’t enough questions for today’s challenge yet.',
        409 when path == '/api/daily-challenge/submit' =>
          'This challenge has ended or was already completed.',
        429 => 'Too many requests. Wait a moment and try again.',
        _ => 'Could not connect to AlphaKidsQuiz. Try again.',
      }, status: response.statusCode);
    }
    return response;
  }

  Map<String, dynamic> _json(http.Response r) =>
      jsonDecode(utf8.decode(r.bodyBytes)) as Map<String, dynamic>;

  Future<Map<String, dynamic>> api(
    String path, {
    Map<String, String>? query,
    Map<String, Object?>? data,
    String? method,
  }) async =>
      _json(await _send(path, query: query, data: data, method: method));

  Future<Map<String, dynamic>?> adminSummary() async {
    if (_adminSession == null) return null;
    final data = await api('/api/admin/me');
    if (data['admin'] == true) return data;
    _adminSession = null;
    return null;
  }

  Future<void> loginAdmin(String username, String password) async {
    final generation = _adultGeneration;
    final response = await _send(
      '/api/admin/login',
      data: {'username': username.trim(), 'password': password},
    );
    final token = RegExp(
      r'(?:^|,\s*)admin_session=(\d+\.[a-f0-9]{32}\.[a-f0-9]{64})(?:;|$)',
    ).firstMatch(response.headers['set-cookie'] ?? '')?.group(1);
    if (_json(response)['ok'] != true || token == null) {
      throw const SiteError('This server needs the mobile admin update.');
    }
    if (_adultGeneration == generation) _adminSession = token;
  }

  Future<void> logoutAdmin() async {
    try {
      await _send('/api/admin/logout', data: {});
    } finally {
      _adminSession = null;
    }
  }

  Student _student(Map<String, dynamic> value) => (
    id: value['id'] as String,
    name: (value['name'] as String).trim(),
    stars: value['stars'] as int,
    level: value['level'] as int,
  );

  Future<Student?> currentStudent() async {
    final body = await api('/api/auth/me');
    if (!body.containsKey('student')) {
      throw const FormatException('Missing student');
    }
    final quiz = body['quiz'];
    if (quiz != null) {
      settings = (
        count: (quiz['count'] as int).clamp(1, 25),
        seconds: (quiz['seconds'] as int).clamp(1, 3600),
        grade: (quiz['grade'] as int).clamp(1, 12),
      );
    }
    if (body['student'] == null || body['student']['managed'] != true) {
      await _clear();
      return null;
    }
    return student = _student(body['student']);
  }

  Future<({String student, String educator})> profiles() async {
    final (account, data) = await (
      currentStudent(),
      api('/api/educator/me'),
    ).wait;
    if (data['educator'] == null) {
      _clearEducator();
    } else {
      educator = _educator(data['educator']);
    }
    return (
      student: account?.name ?? 'Student',
      educator: educator?.name ?? 'Educator',
    );
  }

  Educator _educator(Map<String, dynamic> data) {
    final role = data['role'] == 'parent' ? 'Parent' : 'Teacher';
    final name = (data['name'] as String?)?.trim() ?? '';
    return (
      email: data['email'] as String? ?? '',
      name: name.isEmpty ? role : name,
      role: role,
    );
  }

  Future<void> requestCode(String email, {required bool deleting}) async {
    final result = await api(
      '/api/auth/email',
      data: {'email': email.trim(), 'purpose': deleting ? 'delete' : 'login'},
    );
    if (result['ok'] != true) {
      throw const SiteError('Could not send your code.');
    }
  }

  Future<DeletionGrant> verifyForDeletion(String address, String code) async {
    final data = await api(
      '/api/auth/email',
      data: {'email': address.trim(), 'purpose': 'delete', 'code': code},
    );
    final token = data['token'] as String;
    final email = data['email'] as String;
    if (!RegExp(r'^[a-f0-9]{64}$').hasMatch(token) || !email.contains('@')) {
      throw const SiteError('Could not verify this account.');
    }
    return (email: email, token: token);
  }

  Future<bool> deleteProfile(
    DeletionGrant grant, {
    required bool isStudent,
    required String confirmation,
  }) async {
    if (confirmation != 'DELETE') {
      throw const SiteError('Type DELETE to confirm.');
    }
    final result = _json(
      await _send(
        '/api/account',
        method: 'DELETE',
        deletionToken: grant.token,
        data: {
          'scope': isStudent ? 'student' : 'educator',
          'email': grant.email,
          'confirmation': confirmation,
        },
      ),
    );
    if (result['ok'] != true || result['found'] is! bool) {
      throw const SiteError('Could not confirm account deletion.');
    }
    if (isStudent && result['studentId'] is String) {
      try {
        await forgetChild(result['studentId'] as String);
      } on Exception {
        // Device preferences may be unavailable after a successful deletion.
      }
    }
    if (!isStudent && educator?.email == grant.email) _clearEducator();
    return result['found'] as bool;
  }

  Future<bool> signInEducator(String email, String code) async {
    final generation = _adultGeneration;
    final response = await _send(
      '/api/auth/email',
      data: {'email': email.trim(), 'purpose': 'login', 'code': code},
    );
    final account = _educator(_json(response)['educator']);
    final session = RegExp(
      r'(?:^|,\s*)educator_session=((?:teacher|parent)\.[a-zA-Z0-9_-]+\.\d+\.[a-f0-9]{64})(?:;|$)',
    ).firstMatch(response.headers['set-cookie'] ?? '')?.group(1);
    if (session == null) {
      throw const FormatException('Missing educator session');
    }
    if (_adultGeneration != generation) return false;
    _educatorSession = session;
    educator = account;
    return true;
  }

  // Returning the device to a child must close both adult areas, even
  // when the user presses the system Back button instead of Logout.
  void lockAdults() {
    _adultGeneration++;
    educator = null;
    _adminSession = null;
    _educatorSession = null;
  }

  // One-way cleanup for upgrades. Legacy adult tokens are never read.
  Future<void> clearLegacyAdultTokens() async {
    try {
      await Future.wait([
        _storage.delete(key: _adminKey),
        _storage.delete(key: _educatorKey),
      ]);
    } on Exception {
      // A locked keychain must not prevent launch. Retry on next start.
    }
  }

  Future<void> forgetChild(String id) async {
    if (student?.id == id) await _clear();
    final prefs = await SharedPreferences.getInstance();
    for (final k in prefs.getKeys().where(
      (key) =>
          key.startsWith('best_${id}_') ||
          key.startsWith('quiz_${id}_') ||
          key == 'daily_grade_$id',
    )) {
      await prefs.remove(k);
    }
  }

  void _clearEducator() {
    educator = null;
    _educatorSession = null;
  }

  Future<void> logoutEducator() async {
    try {
      await _send('/api/educator/logout', data: {});
    } finally {
      _clearEducator();
    }
  }

  Future<bool> signIn(String profileCode, String pin) async {
    final response = await _send(
      '/api/auth/profile',
      data: {'profileCode': profileCode, 'pin': pin},
    );
    final account = _student(_json(response)['student']);
    final session = RegExp(r'(?:^|,\s*)kid_session=([a-f0-9]{48})(?:;|$)')
        .firstMatch(response.headers['set-cookie'] ?? '')
        ?.group(1);
    if (session == null) throw const FormatException('Missing student session');
    await _storage.write(key: _sessionKey, value: session);
    student = account;
    return true;
  }

  Future<void> _clear() async {
    student = null;
    await _storage.delete(key: _sessionKey);
  }

  Future<void> logout() async {
    try {
      await _send('/api/auth/logout', data: {});
    } finally {
      await _clear();
    }
  }
}

Future<bool> openWebPage(Uri url) =>
    launchUrl(url, mode: LaunchMode.inAppBrowserView);
