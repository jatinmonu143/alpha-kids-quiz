import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'admin_test.dart' show AdminServer, adminToken, example;
import 'educator_test.dart' show back, results, testData, testQuestions;
import 'quiz_test.dart' show tap;

const _passage = {
  'id': 'p1',
  'title': 'The Little Garden',
  'grade': 4,
  'age': 9,
  'passage': 'A seed landed beside the path. After the spring rain, a little green shoot appeared beneath the leaves.',
  'youtubeVideoId': 'abcdefghijk',
  'youtubeCredit': 'Garden Club',
  'youtubeCreditUrl': 'https://example.test/garden',
  'questions': [
    ...testQuestions,
    {
      'question': 'What appeared after the rain?',
      'optionA': 'A green shoot',
      'optionB': 'Snow',
      'optionC': 'Clouds',
      'optionD': 'Wind',
      'correctAnswer': 'A',
    },
  ],
};

final _questions = [
  for (int i = 1; i <= 5; i++)
    {...example, 'id': 'q$i', 'question': 'What is half of ${i * 2 + 16}?'},
];
final _test = {
  ...testData,
  'title': 'Fractions',
  'subject': 'Math',
  'questionCount': 5,
};

class LibraryServer extends AdminServer {
  bool deleted = false;

  @override
  Future<http.Response> respond(http.Request r) async {
    final path = r.url.path;
    if (expireNext ||
        !(path.startsWith('/api/admin/tests') ||
            path.startsWith('/api/admin/reading-passages') ||
            path == '/api/admin/ai/reading' ||
            path == '/api/admin/reports/r1' ||
            path == '/api/admin/questions')) {
      return super.respond(r);
    }
    expect(r.headers['cookie'], 'admin_session=$adminToken');
    actions.add(r);
    http.Response json(Object value) =>
        http.Response.bytes(utf8.encode(jsonEncode(value)), 200);
    if (r.method == 'DELETE') {
      deleted = true;
      return json({'ok': true, 'deleted': 1});
    }
    switch (path) {
      case '/api/admin/ai/reading':
        return json({
          'ok': true,
          'created': jsonDecode(r.body)['count'],
          'fallbackUsed': true,
        });
      case '/api/admin/reading-passages':
      case '/api/admin/reading-passages/p1':
        if (r.method != 'GET') {
          return json({'ok': true, 'passage': jsonDecode(r.body)});
        }
        return json({
          'page': 1,
          'pages': 1,
          'total': deleted ? 0 : 1,
          'passages': [if (!deleted) _passage],
        });
      case '/api/admin/tests':
        if (r.method == 'POST') {
          return json({
            'ok': true,
            'id': 'term1',
            'accessCode': '01234567',
            'fallbackUsed': true,
          });
        }
        final page = int.parse(r.url.queryParameters['page']!);
        return json({
          'page': page,
          'pages': 2,
          'total': deleted ? 0 : 16,
          'tests': [
            if (!deleted) {..._test, if (page == 2) 'title': 'Geometry'},
          ],
        });
      case '/api/admin/tests/term1':
        if (r.method == 'PUT') return json({'ok': true, 'test': _test});
        expect(r.url.queryParameters, {'includeQuestions': '1', 'pool': '0'});
        return json({'test': _test, 'questions': _questions});
      case '/api/admin/questions':
        if (r.method != 'GET') {
          return json({
            'ok': true,
            'question': {...jsonDecode(r.body), 'id': 'q1'},
          });
        }
        return json({
          'page': 1,
          'pageSize': 15,
          'total': 5,
          'questions': _questions,
        });
      case '/api/admin/tests/term1/results':
        return json({
          'test': _test,
          'questions': _questions,
          'submissions': results,
          'totalSubmissions': 2,
        });
      case '/api/admin/reports/r1':
        return json({
          ...results.first,
          'test': _test,
          'review': testQuestions,
          'answers': {'plant': 'B', 'animal': null},
        });
    }
    throw StateError('Unexpected request $path');
  }
}

Future<void> _text(WidgetTester t, int index, String value) async {
  await t.enterText(find.byType(TextField).at(index), value);
  await t.pumpAndSettle();
}

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  testWidgets(
    'native AI Reading, fallback, search and preview on a small phone',
    (t) async {
      final server = LibraryServer();
      await server.enterAdmin(t, size: const Size(320, 568));
      await tap(t, find.text('MANAGE READING'));
      await tap(t, find.text('AI READING PASSAGE GENERATOR'));
      await _text(t, 0, 'Morning rain');
      await tap(t, find.byTooltip('Increase Passages'));
      await tap(t, find.byTooltip('Increase Questions per passage'));
      await tap(t, find.text('GENERATE & SAVE'));
      expect(server.payload('POST'), {
        'topic': 'Morning rain',
        'age': 9,
        'grade': 4,
        'subject': 'Reading',
        'count': 2,
        'questionCount': 4,
        'allowFallback': true,
      });
      expect(find.textContaining('Fallback content'), findsOneWidget);
      await _text(t, 0, 'Garden');
      await tap(t, find.text('SEARCH'));
      expect(server.actions.last.url.queryParameters['search'], 'Garden');
      await tap(t, find.text('PREVIEW'));
      expect(find.text('Passage Preview'), findsOneWidget);
      expect(find.text('B. Roots ✓'), findsOneWidget);
      expect(server.pages, isEmpty);
    },
  );

  testWidgets(
    'edits validate videos and answers, remove old credits, confirm passage deletion',
    (t) async {
      final server = LibraryServer();
      await server.enterAdmin(t);
      await tap(t, find.text('MANAGE READING'));
      await tap(t, find.text('EDIT'));
      await _text(t, 2, 'bad');
      await tap(t, find.text('SAVE PASSAGE'));
      expect(find.textContaining('11-character YouTube'), findsOneWidget);
      await _text(t, 2, '');
      await tap(t, find.text('ADD QUESTION'));
      await tap(t, find.text('SAVE PASSAGE'));
      expect(find.textContaining('Complete question 4'), findsOneWidget);
      await tap(t, find.text('Remove question'));
      await tap(t, find.text('Remove'));
      await tap(t, find.text('Q2'));
      await _text(t, 3, 'Which of these is a mammal?');
      await tap(t, find.text('SAVE PASSAGE'));
      final updated = server.payload('PUT');
      expect(updated['youtubeCredit'], isNull);
      expect(updated['youtubeCreditUrl'], isNull);
      expect(
        updated['questions'][1]['question'],
        'Which of these is a mammal?',
      );
      expect(updated['questions'][0]['correctAnswer'], 'B');
      await tap(t, find.text('Delete'));
      await tap(t, find.text('Cancel'));
      expect(server.deleted, isFalse);
      await tap(t, find.text('Delete'));
      await tap(t, find.text('Delete').last);
      expect(find.text('No passages yet.'), findsOneWidget);
    },
  );

  testWidgets('manual passage keeps answers across all three tabs', (t) async {
    final server = LibraryServer();
    await server.enterAdmin(t);
    await tap(t, find.text('MANAGE READING'));
    await tap(t, find.text('ADD PASSAGE'));
    await _text(t, 0, 'The garden');
    await _text(t, 1, 'A little seed grew.');
    for (int i = 1; i <= 3; i++) {
      await tap(t, find.text('Q$i'));
      await _text(t, 3, 'Question $i');
      for (int j = 0; j < 4; j++) {
        await _text(t, 4 + j, 'Choice $j');
      }
    }
    await tap(t, find.text('SAVE PASSAGE'));
    expect(server.payload('POST')['questions'][1]['question'], 'Question 2');
    expect(server.payload('POST')['questions'][2]['optionD'], 'Choice 3');
  });

  testWidgets(
    'create AI test, read results and review a submission with the admin session',
    (t) async {
      final server = LibraryServer();
      await server.enterAdmin(t, size: const Size(1194, 834));
      await tap(t, find.text('MANAGE TESTS'));
      await tap(t, find.text('CREATE AI TEST'));
      await tap(t, find.text('GENERATE & CREATE TEST'));
      expect(server.payload('POST')['forceGenerate'], true);
      expect(server.payload('POST')['count'], 10);
      expect(find.text('01234567'), findsOneWidget);
      expect(find.textContaining('includes fallback'), findsOneWidget);
      await back(t);
      await tap(t, find.text('RESULTS'));
      expect(find.text('Test Results'), findsOneWidget);
      expect(find.text('Average 75%'), findsOneWidget);
      await tap(t, find.text('Anya'));
      expect(find.text('Answer Review'), findsOneWidget);
      expect(find.text('1 skipped'), findsOneWidget);
      expect(server.pages, isEmpty);
    },
  );

  testWidgets(
    'new questions inherit test settings and remain in the bank when deselected',
    (t) async {
      final server = LibraryServer();
      await server.enterAdmin(t);
      await tap(t, find.text('MANAGE TESTS'));
      await tap(t, find.text('CREATE MANUAL TEST'));
      await tap(t, find.byTooltip('Increase Grade'));
      await tap(t, find.text('ADD & SELECT QUESTION'));
      await _text(t, 0, 'Which number is even?');
      for (int i = 1; i <= 4; i++) {
        await _text(t, i, ['2', '3', '5', '7'][i - 1]);
      }
      await tap(t, find.text('SAVE QUESTION'));
      expect(server.payload('POST')['grade'], 5);
      expect(server.payload('POST')['subject'], 'Math');
      expect(find.text('Selected Questions (1)'), findsOneWidget);
      await tap(t, find.byTooltip('Remove question 1'));
      expect(find.text('Selected Questions (0)'), findsOneWidget);
      expect(server.actions.where((r) => r.method == 'DELETE'), isEmpty);
    },
  );

  testWidgets(
    'manual tests use a filtered bank and preserve the chosen order',
    (t) async {
      final server = LibraryServer();
      await server.enterAdmin(t);
      await tap(t, find.text('MANAGE TESTS'));
      await tap(t, find.text('CREATE MANUAL TEST'));
      await tap(t, find.text('CREATE TEST'));
      expect(find.text('Select 5 to 100 questions.'), findsOneWidget);
      await tap(t, find.text('CHOOSE FROM BANK'));
      expect(server.actions.last.url.queryParameters, {
        'page': '1',
        'grade': '4',
        'subject': 'Math',
      });
      for (int i = 0; i < 5; i++) {
        await tap(t, find.text('SELECT').first);
      }
      await tap(t, find.text('USE SELECTED (5)').last);
      await tap(t, find.byTooltip('Move question 2 up'));
      await tap(t, find.text('CREATE TEST'));
      expect(server.payload('POST')['questionIds'], [
        'q2',
        'q1',
        'q3',
        'q4',
        'q5',
      ]);
      expect(find.text('Questions (5)'), findsOneWidget);
      await tap(t, find.text('VIEW RESULTS (2)'));
      expect(find.text('Test Results'), findsOneWidget);
    },
  );

  testWidgets(
    'admin pages, edits a bank question and test, then deletes with a warning',
    (t) async {
      final server = LibraryServer();
      await server.enterAdmin(t, size: const Size(320, 568));
      await tap(t, find.text('MANAGE TESTS'));
      await tap(t, find.byTooltip('Next page'));
      expect(find.text('Geometry'), findsOneWidget);
      await tap(t, find.byTooltip('Previous page'));
      await tap(t, find.text('EDIT'));
      await _text(t, 0, 'Practice');
      await tap(t, find.byTooltip('Edit bank question 1'));
      await tap(t, find.text('SAVE QUESTION'));
      expect(server.payload('PUT')['id'], 'q1');
      await tap(t, find.byTooltip('Increase Grade'));
      await tap(t, find.text('SAVE CHANGES'));
      expect(find.textContaining('Remove questions that'), findsOneWidget);
      await tap(t, find.byTooltip('Decrease Grade'));
      await tap(t, find.text('SAVE CHANGES'));
      expect(server.payload('PUT')['title'], 'Practice');
      expect(server.payload('PUT').containsKey('accessCode'), false);
      await tap(t, find.byTooltip('Delete test'));
      expect(
        find.textContaining('submissions will be permanently deleted'),
        findsOneWidget,
      );
      await tap(t, find.text('Delete').last);
      expect(find.text('No tests yet.'), findsOneWidget);
    },
  );

  testWidgets('expired admin session while opening results returns to login', (
    t,
  ) async {
    final server = LibraryServer();
    await server.enterAdmin(t);
    await tap(t, find.text('MANAGE TESTS'));
    server.expireNext = true;
    await tap(t, find.text('VIEW'));
    expect(find.text('Admin Login'), findsOneWidget);
    expect(server.pages, isEmpty);
  });
}
