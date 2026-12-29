import 'dart:convert';

import 'package:alpha_kids_quiz/core/quiz_site.dart';
import 'package:alpha_kids_quiz/main.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

const account = {
  'managed': true,
  'id': 'abc',
  'name': 'Anya',
  'stars': 50,
  'level': 1,
};
final session = 'a' * 48;

Future<void> studentLogin(WidgetTester t) async {
  await t.enterText(find.byType(TextField).first, '1234567890');
  await t.enterText(find.byType(TextField).last, '123456');
  await tap(t, find.text('SIGN IN'));
}

Future<void> unlock(WidgetTester t) async {
  expect(find.text('For grown-ups'), findsOneWidget);
  final number = t
      .widget<Text>(
        find.byWidgetPredicate(
          (w) => w is Text && RegExp(r'^\d{6}$').hasMatch(w.data ?? ''),
        ),
      )
      .data!;
  await t.enterText(
    find.byType(TextField).last,
    number.substring(3) + number.substring(0, 3),
  );
  await tap(t, find.text('Continue'));
}

Future<void> enterEmail(WidgetTester t) async {
  await t.enterText(find.byType(TextField), 'amy@example.test');
  await tap(t, find.text('SEND CODE'));
  await t.enterText(find.byType(TextField), '12345678');
  await tap(t, find.text('VERIFY CODE'));
}

class Server {
  final submissions = <Map<String, dynamic>>[];
  final pages = <Uri>[];
  final queries = <Map<String, String>>[];
  int count = 2;
  int seconds = 10;
  int status = 200;
  bool empty = false;
  bool expire = false;
  late final site = QuizSite(
    MockClient(respond),
    baseUrl: 'https://quiz.example.org',
  );

  Future<http.Response> respond(http.Request r) async {
    final cookie = r.headers['cookie'];
    http.Response json(Object body, {Map<String, String>? headers}) =>
        http.Response(jsonEncode(body), 200, headers: headers ?? const {});
    switch (r.url.path) {
      case '/api/auth/me':
        return json({
          'student': cookie == null ? null : account,
          'quiz': {'count': count, 'seconds': seconds, 'grade': 5},
        });
      case '/api/dashboard':
        expect(cookie, 'kid_session=$session');
        return json({
          ...account,
          'attempts': [],
          'badges': [],
          'levelStart': 0,
          'nextLevel': 100,
          'streak': 0,
        });
      case '/api/leaderboard':
        return json({'scores': []});
      case '/api/educator/me':
        return json({'educator': null});
      case '/api/auth/profile':
        expect(r.method, 'POST');
        expect(jsonDecode(r.body), {
          'profileCode': '1234567890',
          'pin': '123456',
        });
        return json(
          {'student': account},
          headers: {
            'set-cookie':
                'kid_session=$session; Path=/; Secure; HttpOnly; SameSite=Lax',
          },
        );
      case '/api/auth/logout':
        expect(cookie, 'kid_session=$session');
        return json({'ok': true});
      case '/api/quiz/questions':
        expect(cookie, 'kid_session=$session');
        queries.add(r.url.queryParameters);
        return json({
          if (empty)
            'available': [
              {'subject': 'Science', 'grade': 5},
            ],
          'questions': [
            for (var i = 0; !empty && i < count; i++)
              {
                'id': 'id$i',
                'question': 'What is 2 + ${i + 1}?',
                'correctAnswer': 'B',
                'optionA': 'One',
                'optionB': '${i + 3}',
                'optionC': 'Five',
                'optionD': 'Six',
                'explanation': r'Add \(2\) to the second number.',
                'explanationMode': 'mixed',
              },
          ],
        });
      case '/api/quiz/submit':
        expect(cookie, 'kid_session=$session');
        final body = jsonDecode(r.body) as Map<String, dynamic>;
        submissions.add(body);
        if (expire) {
          expire = false;
          return http.Response('', 401);
        }
        if (status != 200) return http.Response('', status);
        final answers = body['answers'] as List;
        final score = answers.where((a) => a['selected'] == 'B').length;
        final percent = (100 * score / answers.length).round();
        return json({
          'ok': true,
          if (percent >= 80)
            'certificate': {
              'name': account['name'],
              'subject': body['subject'],
              'date': '2026-02-21',
              'percent': percent,
            },
          'score': score,
          'total': answers.length,
        });
      default:
        throw StateError('Unexpected URL ${r.url}');
    }
  }

  Future<void> show(
    WidgetTester tester, {
    Size size = const Size(390, 844),
  }) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = size;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      AlphaKidsQuiz(
        site: site,
        openPage: (url) async {
          pages.add(url);
          return true;
        },
      ),
    );
    await tester.pumpAndSettle();
  }

  Future<void> enter(WidgetTester tester) async {
    await show(tester);
    await tap(tester, find.bySemanticsLabel('Play Social Science'));
    await studentLogin(tester);
    expect(find.text('Quiz Time!'), findsOneWidget);
    expect(find.text('Anya'), findsOneWidget);
  }
}

Future<void> tap(
  WidgetTester tester,
  Finder finder, {
  bool settle = true,
}) async {
  await tester.ensureVisible(finder);
  await tester.pump();
  await tester.tap(finder);
  await tester.pump();
  if (settle) await tester.pumpAndSettle();
}

Future<void> advance(WidgetTester tester) async {
  await tester.pump(const Duration(milliseconds: 950));
  await tester.pumpAndSettle();
}

void main() {
  setUp(() {
    FlutterSecureStorage.setMockInitialValues({});
    SharedPreferences.setMockInitialValues({});
  });

  testWidgets('native login, setup, answers, save, review and practice', (
    tester,
  ) async {
    final server = Server();
    await server.enter(tester);
    await tap(tester, find.byTooltip('Increase Class Grade'));
    await tap(tester, find.text('START'));
    expect(server.queries.single, {
      'subject': 'Social Science',
      'grade': '6',
      'limit': '2',
      'suggest': '1',
    });
    expect(find.text('Question 1/2'), findsOneWidget);
    await tap(tester, find.text('One'), settle: false);
    expect(find.text('Not quite!'), findsOneWidget);
    await tap(tester, find.text('Five'), settle: false);
    await tap(tester, find.text('NEXT'), settle: false);
    await tester.pump(const Duration(milliseconds: 950));
    expect(find.text('Question 2/2'), findsOneWidget);
    await tap(tester, find.text('4'), settle: false);
    expect(find.text('Correct!'), findsOneWidget);
    await advance(tester);
    expect(find.text('Results'), findsOneWidget);
    expect(find.text('You earned 10 stars!'), findsOneWidget);
    expect(find.text('New personal best!'), findsOneWidget);
    expect(find.text('EXPLANATION'), findsNWidgets(2));
    expect(server.submissions.single['answers'], [
      {'id': 'id0', 'selected': 'A'},
      {'id': 'id1', 'selected': 'B'},
    ]);
    await tap(tester, find.text('GO TO LEADERBOARD'));
    expect(
      find.text('No scores yet. Play a quiz to be the first!'),
      findsOneWidget,
    );
    await tester.pageBack();
    await tester.pumpAndSettle();
    await tap(tester, find.text('RETRY WRONG ONES'));
    expect(find.textContaining('Question 1/1'), findsOneWidget);
    await tap(tester, find.text('3'), settle: false);
    await advance(tester);
    expect(find.textContaining('Practice Round'), findsOneWidget);
    expect(server.submissions, hasLength(1));
    expect(find.text('Certificate unlocked!'), findsNothing);
    await tap(tester, find.text('PLAY AGAIN'));
    expect(find.text('Quiz Time!'), findsOneWidget);
    expect(server.pages, isEmpty);
  });

  testWidgets('timeout records unanswered, failed saves reuse the attempt ID', (
    tester,
  ) async {
    final server = Server()
      ..count = 1
      ..seconds = 3
      ..status = 503;
    await server.enter(tester);
    await tap(tester, find.text('START'));
    await tester.pump(const Duration(seconds: 3));
    expect(find.text('Time’s up!'), findsOneWidget);
    await advance(tester);
    expect(find.textContaining('Unanswered'), findsOneWidget);
    expect(server.submissions.single['answers'], [
      {'id': 'id0', 'selected': null},
    ]);
    server.status = 200;
    await tap(tester, find.text('RETRY SAVE'));
    expect(server.submissions, hasLength(2));
    expect(server.submissions.last, server.submissions.first);
    expect(find.text('You earned 0 stars!'), findsOneWidget);
  });

  testWidgets(
    'save after session expiry requires sign-in and unlocks certificate',
    (tester) async {
      final server = Server()
        ..count = 1
        ..expire = true;
      await server.enter(tester);
      await tap(tester, find.text('START'));
      await tap(tester, find.text('3'), settle: false);
      await advance(tester);
      expect(server.site.student, isNull);
      await tap(tester, find.text('SIGN IN TO SAVE'));
      await studentLogin(tester);
      expect(find.text('Certificate unlocked!'), findsOneWidget);
      await tap(tester, find.text('DOWNLOAD CERTIFICATE PDF'));
      expect(find.text('Your Certificate'), findsOneWidget);
      expect(find.text('Score: 100%', findRichText: true), findsOneWidget);
      expect(find.text('Date: 2026-02-21', findRichText: true), findsOneWidget);
      expect(server.pages, isEmpty);
      await tap(tester, find.text('BACK TO QUIZ'));
      expect(find.text('Quiz Time!'), findsOneWidget);
      expect(server.submissions.last, server.submissions.first);
    },
  );

  testWidgets('empty question bank and exiting a quiz never submit', (
    tester,
  ) async {
    final server = Server()..empty = true;
    await server.enter(tester);
    await tap(tester, find.text('START'));
    expect(find.textContaining('No questions yet'), findsOneWidget);
    await tap(tester, find.text('Science · Grade 5'));
    server.empty = false;
    await tap(tester, find.text('START'));
    expect(server.queries.last['subject'], 'Science');
    await tap(tester, find.text('EXIT'));
    await tester.pump(const Duration(seconds: 40));
    expect(find.text('Quiz Time!'), findsOneWidget);
    expect(server.submissions, isEmpty);
  });

  testWidgets('cancel login, restore the session after restart and sign out', (
    tester,
  ) async {
    final server = Server();
    await server.show(tester);
    await tap(tester, find.text('STUDENT'));
    await tap(tester, find.text('SIGN IN'));
    expect(find.textContaining('Enter your 10-digit'), findsOneWidget);
    expect(find.text('Student Login'), findsOneWidget);
    await studentLogin(tester);
    expect(find.text('Student Dashboard'), findsOneWidget);
    expect(find.text('No attempts yet. Start with a quiz!'), findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
    final next = Server();
    await next.show(tester);
    expect(find.text('ANYA'), findsOneWidget);
    await tap(tester, find.text('ANYA'));
    await tap(tester, find.text('LOGOUT'));
    expect(find.text('STUDENT'), findsOneWidget);
    expect(await next.site.currentStudent(), isNull);
  });

  testWidgets('backgrounding expires only the visible question', (
    tester,
  ) async {
    final server = Server()..seconds = 6;
    await server.enter(tester);
    await tap(tester, find.text('START'));
    await tester.pump(const Duration(seconds: 1));
    expect(find.textContaining('5s'), findsOneWidget);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    await tester.pump(const Duration(seconds: 60));
    expect(server.submissions, isEmpty);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump();
    expect(find.text('Time’s up!'), findsOneWidget);
    await tester.pump(const Duration(milliseconds: 950));
    expect(find.text('Question 2/2'), findsOneWidget);
    expect(find.textContaining('6s'), findsOneWidget);
    await tap(tester, find.text('EXIT'));
    expect(server.submissions, isEmpty);
  });

  for (final size in [const Size(320, 568), const Size(1024, 768)]) {
    testWidgets('plays and reviews on $size', (tester) async {
      final server = Server()..count = 1;
      await server.show(tester, size: size);
      await tap(tester, find.bySemanticsLabel('Play Science'));
      await studentLogin(tester);
      await tap(tester, find.text('START'));
      await tap(tester, find.text('3'), settle: false);
      await advance(tester);
      expect(find.text('Results'), findsOneWidget);
      await tester.ensureVisible(find.text('Review'));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    });
  }
}
