import 'dart:convert';

import 'package:flutter_math_fork/flutter_math.dart' show Math;
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'activities_test.dart' show Activities, story, question;
import 'admin_test.dart' show AdminServer, example;
import 'quiz_test.dart' show unlock, Server, tap, advance;

class PracticeServer extends Server {
  bool offline = true;
  @override
  Future<http.Response> respond(http.Request r) async {
    if (r.url.path != '/api/questions') return super.respond(r);
    expect(r.method, 'GET');
    expect(r.headers.containsKey('cookie'), isFalse);
    final params = r.url.queryParameters;
    queries.add(params);
    if (offline) return http.Response('', 503);
    final page = int.tryParse(params['page'] ?? '1')!;
    final data = switch (params['subject']) {
      null => {
        'subjects': [
          {'subject': 'Math', 'count': 1},
          {'subject': 'Reading', 'count': 0},
        ],
      },
      'Reading' => {'grades': []},
      _ when params['grade'] == null => {
        'grades': [
          {'grade': 4, 'count': 1},
        ],
      },
      _ when params['slug'] == null => {
        'topics': [
          {
            'title': 'Fractions',
            'slug': 'fractions',
            'count': 11,
            'intro': 'Practice division.',
          },
        ],
      },
      _ => {
        'title': 'Fractions',
        'intro': 'Practice division.',
        'page': page,
        'total': 11,
        'pageSize': 10,
        'questions': [
          {...example, 'question': r'What is \(\frac{18}{2}\)?'},
        ],
      },
    };
    return http.Response(jsonEncode(data), 200);
  }
}

class ReadingServer extends Activities {
  @override
  Future<http.Response> respond(http.Request r) async {
    if (r.url.path == '/api/comprehension/passage') {
      return http.Response(
        jsonEncode({
          'passage': story,
          'questions': [
            question,
            {
              ...question,
              'id': 'story1_1',
              'question': 'What did Tara forget?',
              'correctAnswer': 'C',
            },
          ],
        }),
        200,
      );
    }
    if (r.url.path == '/api/comprehension/submit') {
      submissions.add(jsonDecode(r.body));
      return http.Response(
        '{"ok":true,"score":2,"total":2,"starsEarned":20}',
        200,
      );
    }
    return super.respond(r);
  }
}

void main() {
  setUp(() {
    FlutterSecureStorage.setMockInitialValues({});
    SharedPreferences.setMockInitialValues({});
  });
  final platforms = TargetPlatformVariant(<TargetPlatform>{
    TargetPlatform.android,
    TargetPlatform.iOS,
  });

  testWidgets(
    'public bank handles retry, empty grades, formula questions, paging and back',
    (t) async {
      final s = PracticeServer();
      await s.show(t, size: const Size(320, 568));
      await tap(t, find.text('Question Bank'));
      expect(find.text('RETRY'), findsOneWidget);
      s.offline = false;
      await tap(t, find.text('RETRY'));
      await tap(t, find.text('Reading'));
      expect(find.text('Topics coming soon'), findsOneWidget);
      await t.pageBack();
      await t.pumpAndSettle();
      await tap(t, find.text('Math'));
      await tap(t, find.text('Grade 4'));
      await tap(t, find.text('Fractions'));
      expect(find.text('Answer: C'), findsOneWidget);
      expect(find.text('Divide 18 by two.'), findsOneWidget);
      expect(find.byType(Math), findsWidgets);
      await tap(t, find.byTooltip('Next page'));
      expect(s.queries.last, {
        'subject': 'Math',
        'grade': '4',
        'slug': 'fractions',
        'page': '2',
      });
      expect(find.text('Question 11 · Easy'), findsOneWidget);
      await tap(t, find.byTooltip('Previous page'));
      expect(find.text('Question 1 · Easy'), findsOneWidget);
      expect(s.submissions, isEmpty);
      expect(s.pages, isEmpty);
    },
    variant: platforms,
  );

  testWidgets(
    'rereading preserves score, resets only the current timer and submits once',
    (t) async {
      final s = ReadingServer();
      await s.open(t, 'Comprehension', size: const Size(320, 568));
      await tap(t, find.text('START THIS STORY'));
      await tap(t, find.text('ANSWER QUESTIONS'));
      await tap(t, find.text('Fireflies'), settle: false);
      expect(find.text('Correct!'), findsOneWidget);
      await t.pump(const Duration(milliseconds: 950));
      expect(find.text('Question 2/2'), findsOneWidget);
      await tap(t, find.text('BACK TO PASSAGE'));
      expect(find.textContaining('Every evening'), findsOneWidget);
      await tap(t, find.text('Watch Story'));
      await unlock(t);
      expect(find.text('Open in YouTube'), findsOneWidget);
      t.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      t.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      t.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
      await t.pump(const Duration(seconds: 30));
      t.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      t.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      t.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await t.pump(const Duration(seconds: 30));
      expect(s.submissions, isEmpty);
      // Don't let pumpAndSettle advance the question clock while confetti
      // from the first correct answer is still animating.
      await tap(t, find.text('RESUME QUIZ'), settle: false);
      await t.pump(const Duration(milliseconds: 500));
      expect(find.text('10s'), findsOneWidget);
      expect(find.text('Question 2/2'), findsOneWidget);
      await tap(t, find.text('BACK TO PASSAGE'));
      await t.pageBack();
      await t.pump();
      await t.pump(const Duration(milliseconds: 500));
      await tap(t, find.text('A torch'), settle: false);
      await advance(t);
      expect(find.text('Comprehension Result'), findsOneWidget);
      expect(s.submissions.single['answers'], [
        {'id': 'story1_0', 'selected': 'B'},
        {'id': 'story1_1', 'selected': 'C'},
      ]);
    },
    variant: platforms,
  );

  testWidgets('math admin uses its own endpoint and opens the filtered bank', (
    t,
  ) async {
    final s = AdminServer();
    await s.enterAdmin(t, size: const Size(320, 568));
    await tap(t, find.text('GENERATE MATH'));
    expect(find.text('AI Math Problem Generator'), findsOneWidget);
    await tap(t, find.text('Easy'));
    await t.tap(find.text('Hard').last);
    await t.pumpAndSettle();
    await tap(t, find.byTooltip('Increase Grade'));
    await tap(t, find.text('GENERATE & SAVE'));
    expect(s.actions.last.url.path, '/api/admin/ai/math');
    expect(s.payload('POST'), {
      'grade': 5,
      'age': 9,
      'difficulty': 'Hard',
      'allowFallback': true,
      'count': 5,
    });
    expect(find.textContaining('Fallback questions were used'), findsOneWidget);
    await tap(t, find.text('VIEW QUESTION BANK'));
    expect(s.actions.last.url.queryParameters, {
      'subject': 'Math',
      'grade': '5',
      'difficulty': 'Hard',
      'page': '1',
    });
  });

  testWidgets(
    'formula-only options validate LaTeX and save without delimiters',
    (t) async {
      final s = AdminServer();
      await s.enterAdmin(t, size: const Size(390, 844));
      await tap(t, find.text('MANAGE QUESTIONS'));
      await tap(t, find.text('EDIT'));
      await tap(t, find.text('Math keyboard'));
      expect(find.text('Option B'), findsOneWidget);
      await tap(t, find.byTooltip('Use device keyboard'));
      final source = find.byType(TextField);
      await t.enterText(source, r'\frac{16}{');
      await t.pumpAndSettle();
      expect(find.text('Check the formula syntax.'), findsOneWidget);
      expect(
        t.widget<FilledButton>(find.byType(FilledButton)).onPressed,
        isNull,
      );
      await t.enterText(source, r'\frac{16}{3}');
      await tap(t, find.byTooltip('Math keyboard'));
      await tap(t, find.byTooltip('Move cursor left'));
      await tap(t, find.byTooltip('Backspace'));
      await tap(t, find.text('2'));
      await tap(t, find.byTooltip('Move cursor right'));
      await tap(t, find.text('Apply'));
      await tap(t, find.text('SAVE QUESTION'));
      expect(s.payload('PUT')['optionB'], r'\frac{16}{2}');
      expect(s.payload('PUT')['optionBMode'], 'inline');
    },
    variant: platforms,
  );

  testWidgets(
    'native keyboard builds a fraction, edits mixed text, cancels and saves',
    (t) async {
      final s = AdminServer();
      await s.enterAdmin(t, size: const Size(390, 844));
      await tap(t, find.text('MANAGE QUESTIONS'));
      await tap(t, find.text('EDIT'));
      final source = t
          .widget<TextField>(find.byType(TextField).first)
          .controller!;
      source.value = const TextEditingValue(
        text: 'Find 6 please.',
        selection: TextSelection(baseOffset: 5, extentOffset: 6),
      );
      await t.pumpAndSettle();
      await tap(t, find.text('Inline Formula').first);
      await tap(t, find.text('+'));
      await tap(t, find.text('Algebra'));
      await tap(t, find.text('a/b'));
      expect(find.text('NEXT BLANK'), findsOneWidget);
      expect(find.text('Check the formula syntax.'), findsNothing);
      await tap(t, find.text('Numbers'));
      await tap(t, find.text('2'));
      await tap(t, find.text('NEXT BLANK'));
      await tap(t, find.text('3'));
      await tap(t, find.text('Apply'));
      expect(source.text, r'Find \(6+\frac{2}{3}\) please.');
      source.selection = const TextSelection.collapsed(offset: 9);
      await tap(t, find.text('Block Formula').first);
      await tap(t, find.text('Cancel'));
      expect(source.text, r'Find \(6+\frac{2}{3}\) please.');
      await tap(t, find.text('Block Formula').first);
      await t.enterText(find.byType(TextField), r'\sqrt{16}');
      await t.pumpAndSettle();
      await tap(t, find.text('Apply'));
      expect(source.text, r'Find $$\sqrt{16}$$ please.');
      await tap(t, find.text('SAVE QUESTION'));
      expect(s.payload('PUT')['question'], r'Find $$\sqrt{16}$$ please.');
      expect(s.payload('PUT')['questionMode'], 'mixed');
    },
    variant: platforms,
  );
}
