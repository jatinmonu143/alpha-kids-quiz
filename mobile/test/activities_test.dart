import 'dart:convert';

import 'package:alpha_kids_quiz/features/daily/daily_countdown.dart';
import 'package:alpha_kids_quiz/features/reading/story_video.dart';
import 'package:clock/clock.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'quiz_test.dart'
    show studentLogin, unlock, Server, session, tap, advance;

const story = {
  'id': 'story1',
  'age': 10,
  'title': 'The Moonlit Garden',
  'grade': 5,
  'subject': 'Reading',
  'passage': 'Every evening, Tara went to the garden with a torch. One night, she forgot it.\n\nAs her eyes adjusted, she saw tiny lights above the leaves. Fireflies! She sat quietly and watched them dance until it was time for bed.',
  'youtubeVideoId': 'abc1234defG',
  'youtubeCredit': 'Story Club',
  'youtubeCreditUrl': 'https://example.test/credit',
};

const question = {
  'id': 'story1_0',
  'question': 'What made the tiny lights?',
  'optionA': 'Stars',
  'optionB': 'Fireflies',
  'optionC': 'A torch',
  'optionD': 'The moon',
  'correctAnswer': 'B',
  'explanation': 'The lights were moving above the leaves.',
};
const progress = {
  'stars': 110,
  'level': 2,
  'levelStart': 100,
  'nextLevel': 300,
};

class Activities extends Server {
  var attempted = false;
  var hasVideo = true;
  var listFailed = false;
  var savedScore = 1;
  final date = clock.now().toUtc().toIso8601String().substring(0, 10);
  final loads = <Uri>[];
  @override
  Future<http.Response> respond(http.Request r) async {
    http.Response json(Object data) =>
        http.Response.bytes(utf8.encode(jsonEncode(data)), 200);
    if (r.url.path.startsWith('/api/auth/') ||
        r.url.path == '/api/educator/me') {
      return super.respond(r);
    }
    expect(r.headers['cookie'], 'kid_session=$session');
    loads.add(r.url);
    switch (r.url.path) {
      case '/api/leaderboard':
        return json({'scores': []});
      case '/api/comprehension/list':
        if (listFailed) return http.Response('', 503);
        return json({
          'passages': r.url.queryParameters['grade'] == '5' ? [story] : [],
        });
      case '/api/comprehension/passage':
        return json({
          'passage': {...story, if (!hasVideo) 'youtubeVideoId': null},
          'questions': [question],
        });
      case '/api/daily-challenge/today':
        return json({
          'attempted': attempted,
          'date': date,
          'prevScore': savedScore,
          'prevTotal': attempted ? 1 : null,
          'streak': attempted ? 4 : 3,
          'best': attempted ? 100 : 75,
          'questions': [
            {
              ...question,
              'grade': 6,
              'id': 'q6',
              'question': 'Which insect glows in the dark?',
            },
            {...question, 'grade': 7, 'id': 'q7'},
          ],
        });
      case '/api/comprehension/submit':
      case '/api/daily-challenge/submit':
        final daily = r.url.path.contains('daily-challenge');
        final body = jsonDecode(r.body) as Map<String, dynamic>;
        submissions.add(body);
        if (status != 200) return http.Response('', status);
        final score = body['answers'][0]['selected'] == 'B' ? 1 : 0;
        if (daily) {
          attempted = true;
          savedScore = score;
        }
        return json({
          'ok': true,
          'score': score,
          'total': 1,
          'starsEarned': score * 10,
          ...progress,
          if (daily) ...{
            'streak': 4,
            'best': 100,
          } else
            'newBadges': [
              {'name': 'Reading Hero', 'icon': '📚'},
            ],
        });
      case '/api/dashboard':
        return json({
          ...progress,
          'name': 'Anya',
          'attempts': [],
          'best': 100,
          'streak': 4,
          'badges': [
            {
              'name': 'Reading Hero',
              'icon': '📚',
              'rule': 'Score 80%+ in Reading',
              'earned': true,
            },
            {
              'name': 'Star Learner',
              'icon': '⭐',
              'rule': 'Earn 100+ stars',
              'earned': true,
            },
            {
              'name': 'Math Wizard',
              'icon': '🧮',
              'rule': 'Score 80%+ in Math',
              'earned': false,
            },
            {
              'name': 'Science Explorer',
              'icon': '🔬',
              'rule': 'Score 80%+ in Science',
              'earned': false,
            },
          ],
        });
    }
    throw StateError('Unexpected URL: ${r.url}');
  }

  Future<void> open(
    WidgetTester tester,
    String label, {
    Size size = const Size(390, 844),
  }) async {
    await show(tester, size: size);
    await tap(tester, find.text(label));
    await studentLogin(tester);
  }
}

void main() {
  setUp(() {
    FlutterSecureStorage.setMockInitialValues({});
    SharedPreferences.setMockInitialValues({});
  });

  test('constrains player and credit URLs and uses UTC reset', () {
    expect(
      videoEmbed('abc1234defG')!.toString(),
      'https://www.youtube-nocookie.com/embed/abc1234defG?playsinline=1&rel=0',
    );
    expect(videoEmbed('../redirect'), isNull);
    expect(videoEmbed(null), isNull);
    expect(videoCreditLink('javascript:alert(1)'), isNull);
    expect(videoCreditLink('https://user@example.test/'), isNull);
    expect(dailyReset('2026-12-31'), DateTime.utc(2027, 1, 1));
  });

  testWidgets('browse, read, switch video tabs, credit, review, earn a badge', (
    tester,
  ) async {
    final server = Activities();
    await server.open(tester, 'Comprehension');
    expect(find.text('Comprehension Quiz'), findsOneWidget);
    await tap(tester, find.byTooltip('Increase Grade'));
    expect(find.textContaining('No stories for Grade 6'), findsOneWidget);
    await tap(tester, find.byTooltip('Decrease Grade'));
    await tap(tester, find.text('START THIS STORY'));
    expect(server.loads.last.queryParameters['id'], 'story1');
    expect(find.textContaining('Every evening'), findsOneWidget);
    await tap(tester, find.text('Watch Story'));
    await unlock(tester);
    expect(find.textContaining('Every evening'), findsNothing);
    await tap(tester, find.text('Video credit: Story Club'));
    await unlock(tester);
    await tap(tester, find.text('Open in YouTube'));
    await unlock(tester);
    expect(server.pages.map((u) => u.toString()), [
      'https://example.test/credit',
      'https://www.youtube.com/watch?v=abc1234defG',
    ]);
    await tap(tester, find.text('Read In Text'));
    await tap(tester, find.text('ANSWER QUESTIONS'));
    expect(find.text('10s'), findsOneWidget);
    await tap(tester, find.text('Fireflies'), settle: false);
    await advance(tester);
    expect(find.text('Comprehension Result'), findsOneWidget);
    expect(server.submissions.single['passageId'], 'story1');
    expect(server.submissions.single['answers'], [
      {'id': 'story1_0', 'selected': 'B'},
    ]);
    expect(find.textContaining('Reading Hero unlocked!'), findsOneWidget);
    expect(find.text('190 stars to Level 3'), findsOneWidget);
    expect(find.text('EXPLANATION'), findsOneWidget);
    await tap(tester, find.text('PLAY AGAIN'));
    expect(find.text('Comprehension Quiz'), findsOneWidget);
  });

  testWidgets(
    'failed list, random story without video and exit on a small screen',
    (tester) async {
      final server = Activities()
        ..hasVideo = false
        ..listFailed = true;
      await server.open(tester, 'Comprehension', size: const Size(320, 568));
      server.listFailed = false;
      await tap(tester, find.text('REFRESH STORIES'));
      await tap(tester, find.text('START RANDOM'));
      expect(server.loads.last.queryParameters, {'grade': '5'});
      expect(find.text('Watch Story'), findsNothing);
      await tap(tester, find.text('CHANGE OPTIONS'));
      expect(server.submissions, isEmpty);
    },
  );

  testWidgets(
    'daily challenge by grade, 20 second timer, retry and completed lockout',
    (tester) async {
      final server = Activities()..status = 503;
      await server.open(tester, 'Daily Challenge');
      expect(find.textContaining('Next challenge in'), findsOneWidget);
      expect(find.textContaining('No questions for Grade 5'), findsOneWidget);
      await tap(tester, find.text('Grade 6'));
      await tap(tester, find.text('START DAILY CHALLENGE'));
      expect(find.text('Question 1/1'), findsOneWidget);
      expect(find.text('20s'), findsOneWidget);
      await tap(tester, find.text('Fireflies'), settle: false);
      await advance(tester);
      server.status = 200;
      await tap(tester, find.text('RETRY SAVE'));
      expect(server.submissions.first, server.submissions.last);
      expect(server.submissions.last['date'], server.date);
      expect(server.submissions.last['answers'], [
        {'id': 'q6', 'selected': 'B'},
      ]);
      expect(find.textContaining('Streak: 4 days'), findsOneWidget);
      expect(find.text('New personal best!'), findsOneWidget);
      expect(find.text('PLAY AGAIN'), findsNothing);
      await tap(tester, find.text('REFRESH CHALLENGE'));
      expect(find.text('Score: 1/1 (100%)'), findsOneWidget);
      expect(find.text('START DAILY CHALLENGE'), findsNothing);
      expect(server.pages, isEmpty);
    },
  );

  testWidgets(
    'a second device wins the daily attempt and the app refreshes the official score',
    (tester) async {
      final server = Activities()..status = 409;
      await server.open(tester, 'Daily Challenge');
      await tap(tester, find.text('Grade 7'));
      await tap(tester, find.text('START DAILY CHALLENGE'));
      await tester.pump(const Duration(seconds: 20));
      await advance(tester);
      expect(find.textContaining('already completed'), findsOneWidget);
      expect(find.text('RETRY SAVE'), findsNothing);
      server.attempted = true;
      await tap(tester, find.text('REFRESH CHALLENGE'));
      expect(find.text('Score: 1/1 (100%)'), findsOneWidget);
      expect(server.submissions.single['answers'][0]['selected'], isNull);
    },
  );

  testWidgets(
    'profile shows levels, earned and locked badges and daily records',
    (tester) async {
      final server = Activities();
      await server.open(tester, 'STUDENT');
      expect(find.text('Welcome, Anya'), findsOneWidget);
      expect(find.text('My Rewards'), findsOneWidget);
      expect(find.text('Badges · 2/4'), findsOneWidget);
      expect(find.text('Reading Hero'), findsOneWidget);
      expect(find.text('Math Wizard'), findsOneWidget);
      expect(find.text('Daily personal best: 100%'), findsOneWidget);
      expect(find.byIcon(Icons.lock_outline_rounded), findsNWidgets(2));
      expect(server.pages, isEmpty);
    },
  );

  testWidgets(
    'large text fits the reading controls and daily results on a narrow phone',
    (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = 1.8;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      final server = Activities()..attempted = true;
      await server.open(tester, 'Comprehension', size: const Size(320, 568));
      await tap(tester, find.text('START RANDOM'));
      expect(find.text('Watch Story'), findsOneWidget);
      await tap(tester, find.text('CHANGE OPTIONS'));
      await tap(tester, find.byTooltip('Back'));
      await tester.pumpAndSettle();
      await tap(tester, find.text('Daily Challenge'));
      expect(find.text('Score: 1/1 (100%)'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
}
