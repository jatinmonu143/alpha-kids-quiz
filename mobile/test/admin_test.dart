import 'dart:convert';

import 'package:alpha_kids_quiz/core/quiz_site.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

import 'quiz_test.dart' show tap, unlock;
import 'educator_test.dart' show SchoolServer, back;

final adminToken = "2000000000.${'a' * 32}.${'b' * 64}";
const example = {
  'id': 'q1',
  'question': 'What is half of 18?',
  'optionA': '7',
  'optionB': '8',
  'optionC': '9',
  'optionD': '10',
  'correctAnswer': 'C',
  'explanation': 'Divide 18 by two.',
  'subject': 'Math',
  'grade': 4,
  'difficulty': 'Easy',
  'topicId': 't1',
  'questionMode': 'mixed',
  'optionBMode': 'inline',
  'topic': {'title': 'Fractions'},
};
const request = {
  'id': 'request1',
  'fullName': 'Maya Patel',
  'email': 'maya@example.test',
  'mobile': '555 0101',
  'role': 'teacher',
  'createdAt': '2026-12-18T10:00:00Z',
  'updatedAt': '2026-12-18T10:01:00Z',
};

class AdminServer extends SchoolServer {
  final actions = <http.Request>[];
  int loginStatus = 200;
  bool approved = false,
      removed = false,
      rule = false,
      expireNext = false,
      blocked = false;
  String? fail;
  @override
  Future<http.Response> respond(http.Request r) async {
    final path = r.url.path;
    if (!path.startsWith('/api/admin/')) return super.respond(r);
    actions.add(r);
    http.Response json(Object data, {String? cookie}) => http.Response.bytes(
      utf8.encode(jsonEncode(data)),
      200,
      headers: {'set-cookie': ?cookie},
    );
    if (path == '/api/admin/login') {
      expect(r.method, 'POST');
      expect(jsonDecode(r.body), {
        'username': 'tester',
        'password': 'test-only',
      });
      if (loginStatus != 200) return http.Response('', loginStatus);
      return json({
        'ok': true,
      }, cookie: 'admin_session=$adminToken; Path=/; Secure; HttpOnly');
    }
    expect(r.headers['cookie'], 'admin_session=$adminToken');
    if (expireNext) {
      expireNext = false;
      return http.Response('', 401);
    }
    if (path == fail) return http.Response('', 503);
    switch (path) {
      case '/api/admin/me':
        return json({
          'admin': true,
          'pending': approved ? 0 : 1,
          'questions': 42,
          'allowed': 3,
          'topics': 4,
          'passages': 5,
          'tests': 8,
        });
      case '/api/admin/logout':
        return json({'ok': true});
      case '/api/admin/questions':
        if (r.method == 'GET') {
          return json({
            'questions': [example],
            'total': 42,
            'page': int.parse(r.url.queryParameters['page']!),
            'pageSize': 15,
          });
        }
        if (r.method == 'DELETE' && blocked) return http.Response('', 409);
        return json({'ok': true});
      case '/api/admin/topics':
        if (r.method != 'GET') return json({'ok': true});
        return json({
          'topics': [
            {
              'id': 't1',
              'title': 'Fractions',
              'grade': 4,
              'subject': 'Math',
              'slug': 'fractions',
              'published': true,
            },
            {
              'id': 't2',
              'title': 'Plants',
              'grade': 5,
              'subject': 'Science',
              'slug': 'plants',
              'published': false,
            },
          ],
        });
      case '/api/admin/ai/questions':
      case '/api/admin/ai/math':
        if (status != 200) return http.Response('', status);
        return json({'ok': true, 'created': 5, 'fallbackUsed': true});
      case '/api/admin/educator-registrations':
        if (r.method == 'GET') {
          return json({
            'entries': [
              if (!removed) {...request, 'approved': approved},
            ],
          });
        }
        expect(jsonDecode(r.body), {
          'id': 'request1',
          'updatedAt': request['updatedAt'],
        });
        if (r.method == 'PATCH') {
          approved = true;
          rule = true;
        }
        if (r.method == 'DELETE') removed = true;
        return json({'ok': true});
      case '/api/admin/educators':
        if (r.method == 'GET') {
          return json({
            'entries': [
              if (rule)
                {
                  'id': 'rule1',
                  'role': 'teacher',
                  'kind': 'email',
                  'value': 'maya@example.test',
                  'active': true,
                },
              {
                'id': 'school',
                'role': 'parent',
                'kind': 'domain',
                'value': 'example.edu',
                'active': true,
              },
            ],
          });
        }
        if (r.method == 'DELETE') {
          rule = false;
          approved = false;
        }
        return json({'ok': true});
    }
    throw StateError('Unexpected endpoint $path');
  }

  Future<void> open(WidgetTester t, {Size size = const Size(390, 844)}) async {
    await show(t, size: size);
    if (find.byTooltip('Toggle menu').evaluate().isNotEmpty) {
      await tap(t, find.byTooltip('Toggle menu'));
    }
    await tap(t, find.text('Admin'));
    await unlock(t);
  }

  Future<void> login(WidgetTester t) async {
    await t.enterText(find.byType(TextField).first, 'tester');
    await t.enterText(find.byType(TextField).last, 'test-only');
    await tap(t, find.text('LOGIN'));
  }

  Future<void> enterAdmin(
    WidgetTester t, {
    Size size = const Size(390, 844),
  }) async {
    await open(t, size: size);
    await login(t);
    expect(find.text('Admin Panel'), findsOneWidget);
  }

  Map<String, dynamic> payload(String method) =>
      jsonDecode(actions.lastWhere((r) => r.method == method).body);
}

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  testWidgets(
    'rate limited and incorrect admin login, retry, refresh, native dashboard and logout',
    (t) async {
      final server = AdminServer()..loginStatus = 401;
      await server.open(t, size: const Size(320, 568));
      expect(
        t.widget<TextField>(find.byType(TextField).last).obscureText,
        isTrue,
      );
      await server.login(t);
      expect(find.textContaining('Incorrect username'), findsOneWidget);
      server.loginStatus = 429;
      await server.login(t);
      expect(find.textContaining('Too many sign-in'), findsOneWidget);
      server.loginStatus = 200;
      await server.login(t);
      expect(find.text('42 questions in the bank'), findsOneWidget);
      expect(server.pages, isEmpty);
      await tap(t, find.text('LOGOUT ADMIN'));
      expect(find.text('Admin Login'), findsOneWidget);
      expect(await server.site.adminSummary(), isNull);
    },
  );

  test('admin cookie is scoped to admin endpoints and the origin, independently of both other roles', () async {
    final server = AdminServer();
    await server.site.signIn('1234567890', '123456');
    await server.site.signInEducator('amy@example.test', '12345678');
    await server.site.loginAdmin('tester', 'test-only');
    final restored = QuizSite(
      MockClient(server.respond),
      baseUrl: 'https://quiz.example.org',
    );
    expect(await restored.adminSummary(), isNull);
    expect((await server.site.adminSummary())?['admin'], isTrue);
    final external = QuizSite(
      MockClient(server.respond),
      baseUrl: 'https://other.example.org',
    );
    expect(await external.adminSummary(), isNull);
    await server.site.logoutAdmin();
    expect(await server.site.profiles(), (
      student: 'Anya',
      educator: 'Maya Patel',
    ));
    expect(await server.site.adminSummary(), isNull);
  });

  testWidgets(
    'questions support search, paging, formula edits, topic assignment and confirmed deletion',
    (t) async {
      final server = AdminServer();
      await server.enterAdmin(t);
      await tap(t, find.text('MANAGE QUESTIONS'));
      await t.enterText(find.byType(TextField), 'half');
      await t.pumpAndSettle();
      await tap(t, find.text('SEARCH'));
      expect(server.actions.last.url.queryParameters['search'], 'half');
      await tap(t, find.byTooltip('Next page'));
      expect(server.actions.last.url.queryParameters['page'], '2');
      await tap(t, find.text('EDIT'));
      expect(find.text('Fractions'), findsOneWidget);
      expect(find.text('Plants'), findsNothing);
      await t.enterText(find.byType(TextField).first, r'What is \(18/2\)?');
      await t.pumpAndSettle();
      await tap(t, find.text('SAVE QUESTION'));
      final saved = server.payload('PUT');
      expect(saved['question'], r'What is \(18/2\)?');
      expect(saved['optionBMode'], 'inline');
      expect(saved['topicId'], 't1');
      expect(saved['correctAnswer'], 'C');
      await tap(t, find.text('Delete'));
      await tap(t, find.text('Cancel'));
      expect(server.actions.where((r) => r.method == 'DELETE'), isEmpty);
      server.blocked = true;
      await tap(t, find.text('Delete'));
      await tap(t, find.text('Delete').last);
      expect(find.textContaining('active daily challenge'), findsWidgets);
      expect(server.payload('DELETE'), {'id': 'q1'});
      expect(server.pages, isEmpty);
    },
  );

  testWidgets(
    'new questions require content and save four options with explanation',
    (t) async {
      final server = AdminServer();
      await server.enterAdmin(t, size: const Size(320, 568));
      await tap(t, find.text('MANAGE QUESTIONS'));
      await tap(t, find.text('ADD QUESTION'));
      await tap(t, find.text('SAVE QUESTION'));
      expect(find.text('Question Text is required.'), findsOneWidget);
      for (final (i, text) in [
        '2 + 2?',
        '4',
        '5',
        '6',
        '3',
        'Add two twice.',
      ].indexed) {
        await t.enterText(find.byType(TextField).at(i), text);
      }
      await t.pumpAndSettle();
      await tap(t, find.text('SAVE QUESTION'));
      expect(server.payload('POST')['correctAnswer'], 'A');
      expect(server.payload('POST')['optionD'], '3');
      expect(server.payload('POST')['explanation'], 'Add two twice.');
      expect(find.text('Question Bank (42)'), findsOneWidget);
    },
  );

  testWidgets(
    'AI settings, provider failure, explicit fallback feedback and filtered bank',
    (t) async {
      final server = AdminServer()..status = 502;
      await server.enterAdmin(t);
      await tap(t, find.text('GENERATE'));
      await t.enterText(find.byType(TextField), '101');
      await tap(t, find.text('GENERATE & SAVE'));
      expect(find.textContaining('1 to 100'), findsOneWidget);
      await t.enterText(find.byType(TextField), '5');
      await tap(t, find.byTooltip('Increase Grade'));
      await tap(t, find.text('GENERATE & SAVE'));
      expect(find.textContaining('smaller batch'), findsOneWidget);
      server.status = 200;
      await tap(t, find.text('GENERATE & SAVE'));
      expect(server.payload('POST'), {
        'grade': 5,
        'subject': 'Math',
        'age': 9,
        'difficulty': 'Easy',
        'count': 5,
        'allowFallback': true,
      });
      expect(
        find.textContaining('Fallback questions were used'),
        findsOneWidget,
      );
      await tap(t, find.text('VIEW QUESTION BANK'));
      expect(server.actions.last.url.queryParameters, {
        'subject': 'Math',
        'difficulty': 'Easy',
        'grade': '5',
        'page': '1',
      });
      expect(server.pages, isEmpty);
    },
  );

  testWidgets(
    'approval is confirmed, removing registration preserves access, allowlist removal is distinct',
    (t) async {
      final server = AdminServer();
      await server.enterAdmin(t);
      await tap(t, find.text('REVIEW ACCESS'));
      await tap(t, find.text('APPROVE'));
      await tap(t, find.text('Cancel'));
      expect(server.approved, isFalse);
      await tap(t, find.text('APPROVE'));
      await tap(t, find.text('Approve'));
      expect(server.approved, isTrue);
      await tap(t, find.text('Approved'));
      await tap(t, find.text('Remove'));
      await tap(t, find.text('Remove').last);
      expect(server.removed, isTrue);
      expect(server.rule, isTrue);
      await tap(t, find.text('Allowlist'));
      await tap(t, find.text('Remove').first);
      await tap(t, find.text('Remove').last);
      expect(server.rule, isFalse);
      expect(server.pages, isEmpty);
    },
  );

  testWidgets('access rules support email and domain changes', (t) async {
    final server = AdminServer();
    await server.enterAdmin(t, size: const Size(320, 568));
    await tap(t, find.text('REVIEW ACCESS'));
    await tap(t, find.text('Allowlist'));
    await tap(t, find.text('ADD ACCESS RULE'));
    await t.enterText(find.byType(TextField).last, 'Sam@Example.test');
    await t.pumpAndSettle();
    await tap(t, find.text('SAVE RULE'));
    await tap(t, find.text('Save'));
    expect(server.payload('POST')['value'], 'sam@example.test');
    await tap(t, find.text('EDIT'));
    await t.enterText(find.byType(TextField).last, '@NewSchool.edu');
    await tap(t, find.text('SAVE RULE'));
    await tap(t, find.text('Save'));
    expect(server.payload('PATCH')['value'], 'newschool.edu');
  });

  testWidgets(
    'nested admin expiry returns to login, other roles stay signed in',
    (t) async {
      final server = AdminServer();
      await server.site.signIn('1234567890', '123456');
      await server.site.signInEducator('amy@example.test', '12345678');
      await server.enterAdmin(t);
      await tap(t, find.text('MANAGE QUESTIONS'));
      server.expireNext = true;
      await tap(t, find.text('EDIT'));
      expect(find.text('Admin Login'), findsOneWidget);
      expect(server.site.student?.name, 'Anya');
      expect(server.site.educator?.name, 'Maya Patel');
      expect(await server.site.adminSummary(), isNull);
    },
  );

  testWidgets(
    'tablet dashboard opens the topic editor and shows native tools',
    (t) async {
      final server = AdminServer();
      await server.enterAdmin(t, size: const Size(1194, 834));
      await tap(t, find.text('MANAGE TOPICS'));
      await tap(t, find.text('EDIT').first);
      expect(find.text('Edit Topic'), findsOneWidget);
      await tap(t, find.text('SAVE TOPIC'));
      expect(server.payload('PATCH')['slug'], 'fractions');
      await back(t);
      expect(find.text('MANAGE TESTS'), findsOneWidget);
      expect(find.text('MANAGE READING'), findsOneWidget);
      expect(server.pages, isEmpty);
    },
  );
}
