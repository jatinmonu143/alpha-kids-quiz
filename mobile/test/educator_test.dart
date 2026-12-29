import 'dart:convert';

import 'package:alpha_kids_quiz/core/quiz_site.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'quiz_test.dart'
    show unlock, enterEmail, Server, tap, advance, session, account;

const portalAccount = {
  'name': 'Maya Patel',
  'role': 'parent',
  'email': 'maya@example.test',
};
final portalCookie = 'parent.bWF5YQ.2000000000.${'b' * 64}';
const testData = {
  'id': 'term1',
  'accessCode': '01234567',
  'title': 'Living Things',
  'subject': 'Science',
  'grade': 4,
  'difficulty': 'Easy',
  'term': '1st Term',
  'submissions': 2,
  'questionCount': 2,
};
const testQuestions = [
  {
    'id': 'plant',
    'question': 'Which part of a plant absorbs water?',
    'correctAnswer': 'B',
    'optionA': 'Flowers',
    'optionB': 'Roots',
    'optionC': 'Leaves',
    'optionD': 'Fruit',
    'explanation': 'Roots take in water from the soil.',
  },
  {
    'id': 'animal',
    'question': 'Which animal is a mammal?',
    'correctAnswer': 'A',
    'optionA': 'Whale',
    'optionB': 'Shark',
    'optionC': 'Frog',
    'optionD': 'Snake',
  },
];
const results = [
  {
    'id': 'r1',
    'name': 'Anya',
    'score': 1,
    'total': 2,
    'createdAt': '2026-12-21T07:21:00Z',
  },
  {
    'id': 'r2',
    'name': 'Rehan',
    'score': 2,
    'total': 2,
    'createdAt': '2026-12-21T06:40:00Z',
  },
];

class SchoolServer extends Server {
  Map? registration;
  Map? created;
  bool denied = false;
  bool expired = false;
  bool noResults = false;

  @override
  Future<http.Response> respond(http.Request r) async {
    final path = r.url.path;
    final cookie = r.headers['cookie'];
    final portal = path.startsWith('/api/educator/');
    if (cookie != null) {
      expect(
        cookie,
        portal ? 'educator_session=$portalCookie' : 'kid_session=$session',
      );
    }
    http.Response json(Object value, {String? sessionCookie}) =>
        http.Response.bytes(
          utf8.encode(jsonEncode(value)),
          200,
          headers: {
            if (sessionCookie != null)
              'set-cookie':
                  'educator_session=$sessionCookie; Path=/; HttpOnly; Secure',
          },
        );
    if (path == '/api/educator/me') {
      return json({'educator': cookie == null ? null : portalAccount});
    }
    if (path == '/api/educator/register') {
      registration = jsonDecode(r.body);
      return json({'ok': true});
    }
    if (path == '/api/auth/email') {
      expect(cookie, isNull);
      final data = jsonDecode(r.body);
      expect(data['purpose'], 'login');
      if (data['code'] == null) return json({'ok': true});
      expect(data['code'], '12345678');
      if (denied) return http.Response('', 403);
      return json({'educator': portalAccount}, sessionCookie: portalCookie);
    }
    if (portal) {
      expect(cookie, 'educator_session=$portalCookie');
      if (expired) return http.Response('', 401);
    }
    switch (path) {
      case '/api/educator/logout':
        return json({'ok': true});
      case '/api/educator/tests':
        if (r.method == 'POST') {
          created = jsonDecode(r.body);
          if (status != 200) return http.Response('', status);
          return json({'ok': true, 'id': 'term1', 'accessCode': '01234567'});
        }
        return json({
          'tests': [testData],
          'remaining': 85,
        });
      case '/api/educator/tests/term1':
        return json({
          'test': testData,
          'questions': testQuestions,
          'submissions': noResults ? [] : results,
          'totalSubmissions': noResults ? 0 : 2,
        });
      case '/api/dashboard':
        expect(cookie, isNotNull);
        return json({
          ...account,
          'attempts': [],
          'badges': [],
          'streak': 0,
          'levelStart': 0,
          'nextLevel': 100,
          'tests': [
            {...results.first, 'test': testData},
          ],
        });
      case '/api/educator/reports/r1':
      case '/api/tests/reports/r1':
        expect(cookie, isNotNull);
        return json({
          ...results.first,
          'test': testData,
          'review': testQuestions,
          'answers': {'plant': 'B', 'animal': null},
        });
      case '/api/tests/11111111':
        return http.Response('', 404);
      case '/api/tests/01234567':
        return json({
          'test': testData,
          'questions': [
            for (final q in testQuestions)
              Map.of(q)
                ..remove('correctAnswer')
                ..remove('explanation'),
          ],
        });
      case '/api/tests/01234567/submit':
        submissions.add(jsonDecode(r.body));
        if (status != 200) return http.Response('', status);
        return json({
          'ok': true,
          'score': 1,
          'total': 2,
          if (cookie != null) 'review': testQuestions,
        });
    }
    return super.respond(r);
  }

  Future<void> portal(
    WidgetTester t, {
    Size size = const Size(390, 844),
  }) async {
    await show(t, size: size);
    await tap(t, find.text('EDUCATOR'));
    await unlock(t);
    await tap(t, find.text('CONTINUE WITH EMAIL'));
    await enterEmail(t);
  }
}

Future<void> back(WidgetTester t) async {
  await t.binding.handlePopRoute();
  await t.pumpAndSettle();
}

void main() {
  setUp(() {
    FlutterSecureStorage.setMockInitialValues({});
    SharedPreferences.setMockInitialValues({});
  });

  testWidgets(
    'educator approvals, registration and return to login stay in Flutter',
    (t) async {
      final server = SchoolServer()..denied = true;
      await server.portal(t, size: const Size(320, 568));
      expect(find.textContaining('approved yet'), findsOneWidget);
      await back(t);
      await tap(t, find.text('REGISTER YOUR DETAILS'));
      await tap(t, find.text('SUBMIT REQUEST'));
      expect(server.registration, isNull);
      await tap(t, find.text('Teacher'));
      await tap(t, find.text('Parent').last);
      for (final (i, text) in [
        'Maya Patel',
        '+91 1234567890',
        'maya@example.test',
      ].indexed) {
        await t.enterText(find.byType(TextField).at(i), text);
      }
      await tap(t, find.text('SUBMIT REQUEST'));
      expect(server.registration, {
        'fullName': 'Maya Patel',
        'role': 'parent',
        'mobile': '+91 1234567890',
        'email': 'maya@example.test',
      });
      expect(server.site.educator, isNull);
      expect(find.textContaining('review your request'), findsOneWidget);
      expect(server.pages, isEmpty);
    },
  );

  testWidgets(
    'portal creates a bank test, copies the code and reviews student answers',
    (t) async {
      String? clipboard;
      final messenger =
          TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
      messenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
        if (call.method == 'Clipboard.setData') {
          clipboard = call.arguments['text'];
        }
        return null;
      });
      addTearDown(
        () => messenger.setMockMethodCallHandler(SystemChannels.platform, null),
      );
      final server = SchoolServer();
      await server.portal(t);
      expect(find.text('Teacher/Parent Portal'), findsOneWidget);
      expect(find.text('85 AI questions left today'), findsOneWidget);
      await tap(t, find.text('CREATE TEST'));
      await t.enterText(find.byType(TextField), 'Living Things');
      await t.pumpAndSettle();
      await t.tap(find.byType(DropdownButton<String>).at(1));
      await t.pumpAndSettle();
      await tap(t, find.text('Science').last);
      await t.tap(find.byType(DropdownButton<String>).at(2));
      await t.pumpAndSettle();
      await tap(t, find.text('Easy').last);
      for (var i = 0; i < 5; i++) {
        await tap(t, find.byTooltip('Decrease Questions'));
      }
      await tap(t, find.text('Use question bank only'));
      await tap(t, find.text('CREATE TEST'));
      expect(server.created, {
        'title': 'Living Things',
        'subject': 'Science',
        'grade': 4,
        'age': 9,
        'term': '1st Term',
        'difficulty': 'Easy',
        'count': 5,
        'autoGenerate': false,
        'forceGenerate': false,
      });
      expect(find.text('Test Details'), findsOneWidget);
      await tap(t, find.byTooltip('Copy code'));
      expect(clipboard, '01234567');
      expect(find.text('Average 75%'), findsOneWidget);
      await tap(t, find.text('Anya'));
      expect(find.text('Performance Report'), findsOneWidget);
      expect(find.text('1 skipped'), findsOneWidget);
      expect(find.text('Roots take in water from the soil.'), findsOneWidget);
      await back(t);
      await back(t);
      await tap(t, find.byTooltip('Logout'));
      expect(server.site.educator, isNull);
      expect(find.text('Teacher/Parent Login'), findsOneWidget);
      expect(server.pages, isEmpty);
    },
  );

  testWidgets(
    'fill missing, quota recovery, AI shortcut and empty test reports',
    (t) async {
      final server = SchoolServer()
        ..status = 429
        ..noResults = true;
      await server.portal(t, size: const Size(320, 568));
      await tap(t, find.text('CREATE TEST'));
      await tap(t, find.text('CREATE TEST (FILL MISSING)'));
      expect(server.created?['autoGenerate'], true);
      expect(server.created?['forceGenerate'], false);
      expect(find.textContaining('Daily AI limit reached'), findsOneWidget);
      await back(t);
      server.status = 200;
      await tap(t, find.text('AI GENERATE'));
      await tap(t, find.text('GENERATE & CREATE TEST'));
      expect(server.created?['forceGenerate'], true);
      expect(find.textContaining('No submissions yet'), findsOneWidget);
      await tap(t, find.text('Q1'));
      expect(find.text('Roots'), findsOneWidget);
      expect(server.pages, isEmpty);
    },
  );

  testWidgets(
    'guest joins with leading zero, timeout, retry and no quiz rewards',
    (t) async {
      final server = SchoolServer()
        ..seconds = 3
        ..status = 503;
      await server.show(t);
      await tap(t, find.text('Tests'));
      await tap(t, find.text('START TEST'));
      expect(find.textContaining('Please enter'), findsOneWidget);
      await t.enterText(find.byType(TextField).last, '11111111');
      await tap(t, find.text('START TEST'));
      expect(find.textContaining('Test not found'), findsOneWidget);
      expect(find.byType(TextField), findsOneWidget);
      await t.enterText(find.byType(TextField).last, '01 234567');
      await tap(t, find.text('START TEST'));
      await tap(t, find.text('Roots'), settle: false);
      expect(find.text('Answer recorded'), findsOneWidget);
      expect(find.text('Correct!'), findsNothing);
      expect(find.text('Not quite!'), findsNothing);
      await advance(t);
      await t.pump(const Duration(seconds: 3));
      await advance(t);
      expect(find.text('Test Results'), findsOneWidget);
      expect(find.textContaining('Score:'), findsNothing);
      expect(find.text('Review'), findsNothing);
      expect(server.submissions.single['answers'], {
        'plant': 'B',
        'animal': null,
      });
      expect(server.submissions.single['name'], 'Guest');
      expect(server.submissions.single.containsKey('studentId'), isFalse);
      server.status = 200;
      await tap(t, find.text('RETRY SAVE'));
      expect(server.submissions.first, server.submissions.last);
      expect(find.text('Test submitted successfully!'), findsOneWidget);
      expect(find.textContaining('Score: 1/2 (50%)'), findsOneWidget);
      expect(find.text('Review'), findsNothing);
      expect(find.textContaining('stars'), findsNothing);
      expect(find.text('GO TO LEADERBOARD'), findsNothing);
      await tap(t, find.text('HOME'));
      expect(find.text('Learn. Play. Level Up.'), findsOneWidget);
      expect(server.pages, isEmpty);
    },
  );

  testWidgets(
    'signed-in test shows the server review only after submission',
    (t) async {
      final server = SchoolServer();
      await server.site.signIn('1234567890', '123456');
      await server.show(t);
      await tap(t, find.text('Tests'));
      await t.enterText(find.byType(TextField).last, '01234567');
      await tap(t, find.text('START TEST'));
      await tap(t, find.text('Roots'), settle: false);
      expect(find.text('Answer recorded'), findsOneWidget);
      expect(find.textContaining('Roots take in water'), findsNothing);
      expect(find.textContaining('Score:'), findsNothing);
      await advance(t);
      await tap(t, find.text('Shark'), settle: false);
      await advance(t);
      expect(find.textContaining('Score: 1/2 (50%)'), findsOneWidget);
      expect(find.text('Review'), findsOneWidget);
      expect(find.textContaining('Roots take in water'), findsOneWidget);
      expect(server.submissions.single['studentId'], account['id']);
    },
    variant: TargetPlatformVariant(<TargetPlatform>{
      TargetPlatform.android,
      TargetPlatform.iOS,
    }),
  );

  testWidgets(
    'student dashboard opens a saved report independently of the educator session',
    (t) async {
      final server = SchoolServer();
      await server.site.signIn('1234567890', '123456');
      await server.site.signInEducator('amy@example.test', '12345678');
      await server.show(t);
      await tap(t, find.text('ANYA'));
      expect(find.text('My Test Reports'), findsOneWidget);
      await tap(t, find.text('Living Things'));
      expect(find.text('Performance Report'), findsOneWidget);
      expect(find.textContaining('Your answer: B'), findsOneWidget);
      expect(server.pages, isEmpty);
    },
  );

  test(
    'only student sessions restore and educator expiry preserves the student',
    () async {
      final server = SchoolServer();
      await server.site.signIn('1234567890', '123456');
      await server.site.signInEducator('amy@example.test', '12345678');
      final restored = QuizSite(
        MockClient(server.respond),
        baseUrl: 'https://quiz.example.org',
      );
      expect((await restored.profiles()).educator, 'Educator');
      expect(await server.site.profiles(), (
        student: 'Anya',
        educator: 'Maya Patel',
      ));
      server.expired = true;
      await expectLater(
        server.site.api('/api/educator/tests'),
        throwsA(isA<SiteError>()),
      );
      expect(server.site.educator, isNull);
      expect((await restored.profiles()).student, 'Anya');
      expect(server.site.educator, isNull);
    },
  );
}
