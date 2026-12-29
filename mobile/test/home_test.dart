import 'quiz_test.dart' show unlock;

import 'dart:convert';

import 'package:alpha_kids_quiz/core/quiz_site.dart';
import 'package:alpha_kids_quiz/main.dart';
import 'package:alpha_kids_quiz/widgets/quiz_button.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';

http.Response guest(http.Request request) {
  final key = request.url.path == '/api/auth/me' ? 'student' : 'educator';
  return http.Response(jsonEncode({key: null}), 200);
}

Future<void> showHome(
  WidgetTester tester, {
  Size size = const Size(390, 844),
  double scale = 1,
  http.Response Function(http.Request) respond = guest,
  Future<bool> Function(Uri)? launch,
}) async {
  tester.view.devicePixelRatio = 1;
  tester.view.physicalSize = size;
  tester.platformDispatcher.textScaleFactorTestValue = scale;
  addTearDown(tester.view.reset);
  addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
  final site = QuizSite(
    MockClient((request) async => respond(request)),
    baseUrl: 'https://quiz.example.org/',
  );
  await tester.pumpWidget(
    AlphaKidsQuiz(site: site, openPage: launch ?? (_) async => true),
  );
  await tester.pumpAndSettle();
}

Future<void> tap(WidgetTester tester, Finder item) async {
  await tester.ensureVisible(item);
  await tester.pumpAndSettle();
  await tester.tap(item);
  await tester.pumpAndSettle();
}

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));
  testWidgets('loads the two Next.js profiles and displays their labels', (
    tester,
  ) async {
    final requests = <Uri>[];
    await showHome(
      tester,
      respond: (request) {
        requests.add(request.url);
        if (request.url.path == '/api/auth/me') {
          return http.Response(
            '{"student":{"managed":true,"id":"a","name":"  Anya ","stars":10,"level":1}}',
            200,
          );
        }
        return http.Response('{"educator":{"role":"parent","name":""}}', 200);
      },
    );
    expect(
      requests.map((uri) => uri.toString()),
      unorderedEquals([
        'https://quiz.example.org/api/auth/me',
        'https://quiz.example.org/api/educator/me',
      ]),
    );
    expect(find.text('ANYA'), findsOneWidget);
    expect(find.text('EDUCATOR'), findsOneWidget);
  });

  testWidgets(
    'subject buttons request native student login without opening the web',
    (tester) async {
      final urls = <Uri>[];
      await showHome(
        tester,
        launch: (uri) async {
          urls.add(uri);
          return true;
        },
      );
      expect(find.text('Learn. Play. Level Up.'), findsOneWidget);
      expect(find.text('PLAY NOW'), findsNWidgets(4));
      for (final subject in ['Math', 'Science', 'Social Science', 'Grammar']) {
        expect(find.text(subject), findsOneWidget);
        await tap(tester, find.bySemanticsLabel('Play $subject'));
        expect(find.text('Student Login'), findsOneWidget);
        await tester.pageBack();
        await tester.pumpAndSettle();
      }
      expect(urls, isEmpty);
    },
  );

  testWidgets('student, educator and admin entry points stay native', (
    tester,
  ) async {
    final paths = <String>[];
    await showHome(
      tester,
      launch: (uri) async {
        paths.add(uri.path);
        return true;
      },
    );
    await tap(tester, find.text('STUDENT'));
    expect(find.text('Student Login'), findsOneWidget);
    await tester.pageBack();
    await tester.pumpAndSettle();
    await tap(tester, find.text('EDUCATOR'));
    await unlock(tester);
    expect(find.text('Teacher/Parent Login'), findsOneWidget);
    await tester.pageBack();
    await tester.pumpAndSettle();
    await tap(tester, find.byTooltip('Toggle menu'));
    await tap(tester, find.text('Admin'));
    await unlock(tester);
    expect(find.text('Admin Login'), findsOneWidget);
    await tester.pageBack();
    await tester.pumpAndSettle();
    for (final label in ['Comprehension', 'Daily Challenge']) {
      await tap(tester, find.text(label));
      expect(find.text('Student Login'), findsOneWidget);
      await tester.pageBack();
      await tester.pumpAndSettle();
    }
    await tap(tester, find.text('Tests'));
    expect(find.text('Join a Test'), findsOneWidget);
    await tester.pageBack();
    await tester.pumpAndSettle();
    await tap(tester, find.text('TEACHER/PARENT LOGIN'));
    await unlock(tester);
    expect(find.text('Teacher/Parent Login'), findsOneWidget);
    expect(paths, isEmpty);
  });

  testWidgets('failed requests keep home usable and support retry', (
    tester,
  ) async {
    var offline = true;
    await showHome(
      tester,
      respond: (request) =>
          offline ? http.Response('offline', 503) : guest(request),
    );
    expect(find.byType(QuizButton), findsNWidgets(5));
    offline = false;
    await tap(tester, find.text('Retry'));
    expect(find.text('Retry'), findsNothing);
    expect(find.text('Learn. Play. Level Up.'), findsOneWidget);
  });

  for (final (width, height, scale, columns) in [
    (320, 568, 1.0, 2),
    (390, 844, 2.0, 1),
    (844, 390, 1.0, 4),
    (768, 1024, 1.0, 4),
    (1194, 834, 1.0, 4),
  ]) {
    testWidgets('responsive home at ${width}x$height with text scale $scale', (
      tester,
    ) async {
      await showHome(
        tester,
        size: Size(width.toDouble(), height.toDouble()),
        scale: scale,
      );
      final buttons = find.text('PLAY NOW');
      final rows = [
        for (var i = 0; i < 4; i++) tester.getCenter(buttons.at(i)).dy,
      ];
      expect(rows.toSet(), hasLength(4 ~/ columns));
      await tester.ensureVisible(find.text('TEACHER/PARENT LOGIN'));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    });
  }
}
