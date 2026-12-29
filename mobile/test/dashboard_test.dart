import 'dart:convert';
import 'dart:typed_data';

import 'package:alpha_kids_quiz/features/certificate/certificate.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart'
    show FlutterSecureStorage;
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'quiz_test.dart' show studentLogin, Server, session, tap;

const receipt = {
  'name': 'Anya Patel',
  'percent': 80,
  'subject': 'Science',
  'date': '2026-12-18',
};
const savedQuiz = {
  'mode': 'quiz',
  'subject': 'Science',
  'score': 4,
  'total': 5,
  'createdAt': '2026-12-18T09:18:00Z',
  'certificate': receipt,
};

class DashboardServer extends Server {
  int dashboardStatus = 200;
  int boardStatus = 200;
  int requests = 0;
  bool noScores = false;

  @override
  Future<http.Response> respond(http.Request r) async {
    http.Response json(Object data) =>
        http.Response.bytes(utf8.encode(jsonEncode(data)), 200);
    if (r.url.path == '/api/dashboard') {
      expect(r.headers['cookie'], 'kid_session=$session');
      if (dashboardStatus != 200) return http.Response('', dashboardStatus);
      return json({
        'name': 'Anya Patel',
        'stars': 240,
        'level': 2,
        'levelStart': 100,
        'nextLevel': 300,
        'best': 100,
        'streak': 4,
        'badges': [
          {
            'name': 'Reading Hero',
            'rule': 'Score 80%+ in Reading',
            'earned': true,
            'earnedAt': '2026-12-15T11:45:00Z',
          },
          {
            'name': 'Star Learner',
            'rule': 'Earn 100+ stars',
            'earned': true,
            'earnedAt': '2026-12-16T12:30:00Z',
          },
          {
            'name': 'Math Wizard',
            'rule': 'Score 80%+ in Math',
            'earned': false,
          },
          {
            'name': 'Science Explorer',
            'rule': 'Score 80%+ in Science',
            'earned': true,
            'earnedAt': '2026-12-18T09:18:00Z',
          },
        ],
        'attempts': [
          savedQuiz,
          {
            ...savedQuiz,
            'score': 5,
            'mode': 'daily',
            'subject': 'Mixed',
            'certificate': null,
          },
          {
            ...savedQuiz,
            'mode': 'comprehension',
            'subject': 'Reading Comprehension',
            'certificate': null,
          },
          {...savedQuiz, 'score': 2, 'certificate': null},
        ],
      });
    }
    if (r.url.path == '/api/leaderboard') {
      requests++;
      if (boardStatus != 200) return http.Response('', boardStatus);
      return json({
        'scores': [
          if (!noScores)
            for (final (index, name) in [
              'Aarav Sharma',
              'Maya Shah',
              'Sam Wilson',
              'Priya Singh',
              'Anya Patel',
              'Kabir Roy',
              'Meera Iyer',
            ].indexed)
              {
                'studentName': name,
                'subject': [
                  'Math',
                  'Daily Challenge',
                  'Reading Comprehension',
                  'Social Science',
                  'Science',
                  'Grammar',
                  'Math',
                ][index],
                'score': [100, 100, 90, 90, 80, 80, 75][index],
                'createdAt': '2026-12-${18 - index}T08:00:00Z',
              },
        ],
      });
    }
    return super.respond(r);
  }

  Future<void> dashboard(
    WidgetTester tester, {
    Size size = const Size(390, 844),
  }) async {
    await show(tester, size: size);
    await tap(tester, find.text('STUDENT'));
    await studentLogin(tester);
  }
}

class SavePicker extends FilePickerPlatform {
  String? filename;
  String? mime;
  Uint8List? savedBytes;
  bool cancel = false;
  bool fail = false;
  @override
  Future<Uri?> saveFile({
    required String fileName,
    required Uint8List bytes,
    required String mimeType,
    String? dialogTitle,
    String? initialDirectory,
    List<String>? allowedExtensions,
    Function(FilePickerStatus)? onFileSaving,
    DarwinOptions darwinOptions = const DarwinOptions(),
    WindowsOptions windowsOptions = const WindowsOptions(),
    LinuxOptions linuxOptions = const LinuxOptions(),
    WebOptions webOptions = const WebOptions(),
  }) async {
    if (fail) throw Exception('No storage');
    if (cancel) return null;
    filename = fileName;
    mime = mimeType;
    savedBytes = bytes;
    return Uri.file('/documents/$fileName');
  }
}

void main() {
  setUp(() {
    FlutterSecureStorage.setMockInitialValues({});
    SharedPreferences.setMockInitialValues({});
  });

  testWidgets(
    'dashboard, saved quiz certificate, cancel, retry and save a real PDF',
    (tester) async {
      final previous = FilePickerPlatform.instance;
      final picker = SavePicker()..cancel = true;
      FilePickerPlatform.instance = picker;
      addTearDown(() => FilePickerPlatform.instance = previous);
      final server = DashboardServer();
      await server.dashboard(tester);
      expect(find.text('Student Dashboard'), findsOneWidget);
      expect(find.text('Welcome, Anya Patel'), findsOneWidget);
      expect(find.text('240'), findsOneWidget);
      expect(find.text('60 stars to Level 3'), findsOneWidget);
      expect(find.textContaining('Earned '), findsNWidgets(3));
      expect(find.text('Quiz · Science'), findsNWidgets(2));
      expect(find.text('Daily Challenge · Mixed'), findsOneWidget);
      expect(find.text('Reading Comprehension'), findsOneWidget);
      expect(find.text('View Certificate'), findsOneWidget);
      await tap(tester, find.text('View Certificate'));
      expect(find.text('Date: 2026-12-18', findRichText: true), findsOneWidget);
      expect(find.text('Score: 80%', findRichText: true), findsOneWidget);
      final download = find.text('DOWNLOAD CERTIFICATE PDF');
      await tap(tester, download);
      expect(find.text('Your certificate was saved.'), findsNothing);
      picker
        ..cancel = false
        ..fail = true;
      await tap(tester, download);
      expect(find.textContaining('Could not save'), findsOneWidget);
      picker.fail = false;
      await tap(tester, download);
      expect(find.text('Your certificate was saved.'), findsOneWidget);
      expect(picker.mime, 'application/pdf');
      expect(picker.filename, 'Certificate-Anya_Patel-Science-2026-12-18.pdf');
      expect(latin1.decode(picker.savedBytes!), startsWith('%PDF-'));
      expect(latin1.decode(picker.savedBytes!), contains('%%EOF'));
      await tap(tester, find.text('BACK TO DASHBOARD'));
      await tap(tester, find.text('GO TO LEADERBOARD'));
      expect(find.text('Maya Shah'), findsOneWidget);
      expect(server.pages, isEmpty);
    },
  );

  testWidgets(
    'leaderboard opens for guests and supports refresh, retry and empty state',
    (tester) async {
      final server = DashboardServer()..boardStatus = 503;
      await server.show(tester);
      await tap(tester, find.text('Leaderboard'));
      expect(find.text('Could not load the leaderboard.'), findsOneWidget);
      server.boardStatus = 200;
      await tap(tester, find.text('RETRY'));
      expect(find.text('100%'), findsNWidgets(2));
      expect(
        tester.getTopLeft(find.text('Aarav Sharma')).dy,
        lessThan(tester.getTopLeft(find.text('Maya Shah')).dy),
      );
      server.noScores = true;
      await tap(tester, find.byTooltip('Refresh'));
      expect(find.textContaining('No scores yet'), findsOneWidget);
      expect(server.requests, 3);
      expect(server.pages, isEmpty);
    },
  );

  testWidgets('dashboard handles lost connection and an expired session', (
    tester,
  ) async {
    final server = DashboardServer()..dashboardStatus = 503;
    await server.dashboard(tester);
    server.dashboardStatus = 200;
    await tap(tester, find.text('RETRY'));
    expect(find.text('Welcome, Anya Patel'), findsOneWidget);
    server.dashboardStatus = 401;
    await tap(tester, find.byTooltip('Refresh'));
    expect(find.text('Welcome, Anya Patel'), findsNothing);
    expect(server.site.student, isNull);
    server.dashboardStatus = 200;
    await tap(tester, find.text('SIGN IN AGAIN'));
    await studentLogin(tester);
    expect(find.text('Welcome, Anya Patel'), findsOneWidget);
  });

  test('rejects invalid certificates and sanitizes filenames', () {
    expect(Certificate.fromJson(null), isNull);
    expect(Certificate.fromJson({...receipt, 'percent': 79}), isNull);
    expect(Certificate.fromJson({...receipt, 'percent': 102}), isNull);
    expect(Certificate.fromJson({...receipt, 'date': '2026-02-30'}), isNull);
    final cert = Certificate.fromJson({...receipt, 'name': 'Alex/../test'})!;
    expect(cert.filename, isNot(contains('/')));
  });

  for (final (size, scale) in [
    (const Size(320, 568), 1.8),
    (const Size(1024, 768), 1.0),
  ]) {
    testWidgets(
      'dashboard, leaderboard and certificate fit $size with scale $scale',
      (tester) async {
        tester.platformDispatcher.textScaleFactorTestValue = scale;
        addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
        final server = DashboardServer();
        await server.dashboard(tester, size: size);
        await tap(tester, find.text('View Certificate'));
        await tap(tester, find.text('BACK TO DASHBOARD'));
        await tap(tester, find.text('GO TO LEADERBOARD'));
        expect(find.text('Aarav Sharma'), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );
  }
}
