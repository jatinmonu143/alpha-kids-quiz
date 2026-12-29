import 'dart:convert';

import 'package:alpha_kids_quiz/core/app_links.dart';
import 'package:alpha_kids_quiz/core/diagnostics.dart';
import 'package:alpha_kids_quiz/core/quiz_site.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'admin_test.dart' show AdminServer;
import 'phase8_test.dart' show PracticeServer;
import 'quiz_test.dart' show Server, tap;

const base = 'https://alpha-kids-quiz.vercel.app';

class OperationsServer extends AdminServer {
  @override
  Future<http.Response> respond(http.Request request) async {
    if (request.url.path == '/api/admin/monitoring') {
      expect(request.headers['cookie'], startsWith('admin_session='));
      return http.Response(
        jsonEncode({
          'from': '2026-12-21',
          'through': '2026-12-27',
          'enabled': true,
          'limiter': 'PostgreSQL',
          'stats': [
            ['AI failures', 4],
            ['App reports', 1],
          ],
          'events': [
            {
              'area': 'quiz',
              'platform': 'ios',
              'event': 'native_crash',
              'count': 1,
            },
          ],
        }),
        200,
      );
    }
    return super.respond(request);
  }
}

void main() {
  final platforms = TargetPlatformVariant(<TargetPlatform>{
    TargetPlatform.android,
    TargetPlatform.iOS,
  });
  setUp(() {
    FlutterSecureStorage.setMockInitialValues({});
    SharedPreferences.setMockInitialValues({});
  });

  test('trusted links allow only supported public paths', () {
    final topic = AppLink.parse(
      Uri.parse('$base/questions/social-science/grade-12/our-world'),
    );
    expect(topic?.subject, 'Social Science');
    expect(topic?.grade, 12);
    expect(topic?.slug, 'our-world');
    expect(
      AppLink.parse(Uri.parse('$base/test/00001000?name=secret'))?.code,
      '00001000',
    );
    for (final url in [
      'http://alpha-kids-quiz.vercel.app/test/00001000',
      'https://other.example/test/00001000',
      '$base:8443/test/00001000',
      '$base/test/123',
      '$base/account',
      '$base/admin',
      '$base/questions/math/grade-13',
      '$base/questions/math/grade-2/foo%2Fbar',
      '$base/test/99999999/more',
      'https://name@alpha-kids-quiz.vercel.app/leaderboard',
    ]) {
      expect(AppLink.parse(Uri.parse(url)), isNull, reason: url);
    }
  });

  testWidgets(
    'cold test link, invalid warm link, leaderboard, and back navigation',
    (t) async {
      t.binding.platformDispatcher.defaultRouteNameTestValue =
          '$base/test/00123456?name=ignored';
      addTearDown(t.binding.platformDispatcher.clearDefaultRouteNameTestValue);
      final s = Server();
      await s.show(t);
      expect(find.text('Join a Test'), findsOneWidget);
      expect(
        t.widget<TextField>(find.byType(TextField).last).controller!.text,
        '00123456',
      );
      expect(find.text('ignored'), findsNothing);
      expect(s.submissions, isEmpty);
      await t.binding.handlePopRoute();
      await t.pumpAndSettle();
      await t.binding.handlePushRoute('https://example.test/test/00000000');
      await t.pumpAndSettle();
      expect(find.text('Learn. Play. Level Up.'), findsOneWidget);
      await t.binding.handlePushRoute('$base/leaderboard');
      await t.pumpAndSettle();
      expect(find.textContaining('No scores yet'), findsOneWidget);
      await t.binding.handlePopRoute();
      await t.pumpAndSettle();
      expect(find.text('Learn. Play. Level Up.'), findsOneWidget);
      expect(s.pages, isEmpty);
    },
    variant: platforms,
  );

  testWidgets(
    'a platform link opens a published topic without forwarding query parameters',
    (t) async {
      final s = PracticeServer()..offline = false;
      await s.show(t);
      await t.binding.defaultBinaryMessenger.handlePlatformMessage(
        'flutter/navigation',
        const JSONMethodCodec().encodeMethodCall(
          const MethodCall('pushRouteInformation', {
            'location':
                '$base/questions/math/grade-4/fractions?name=ignored&page=7',
          }),
        ),
        (_) {},
      );
      await t.pumpAndSettle();
      expect(find.text('Fractions'), findsOneWidget);
      expect(s.queries.last, {
        'subject': 'Math',
        'grade': '4',
        'slug': 'fractions',
        'page': '1',
      });
      expect(s.pages, isEmpty);
    },
    variant: platforms,
  );

  testWidgets('admin monitoring loads privately on a narrow phone', (t) async {
    final s = OperationsServer();
    await s.enterAdmin(t, size: const Size(320, 640));
    await tap(t, find.text('VIEW MONITORING'));
    expect(find.text('AI failures'), findsOneWidget);
    expect(find.textContaining('native crash'), findsOneWidget);
    expect(t.takeException(), isNull);
  }, variant: platforms);

  test('diagnostics discard sensitive text, deduplicate and retry without session credentials', () async {
    final sent = <Map>[];
    final client = MockClient((r) async {
      expect(r.url.toString(), 'https://example.test/api/diagnostics');
      expect(r.headers['cookie'], isNull);
      expect(r.headers['authorization'], isNull);
      expect(r.followRedirects, isFalse);
      sent.add(jsonDecode(r.body));
      return http.Response('', sent.length == 1 ? 503 : 204);
    });
    final url = Uri.parse('https://example.test');
    final reporter = Diagnostics(client, url);
    final stack = StackTrace.fromString(
      'private@email.invalid 12345678 at package:alpha_kids_quiz/features/quiz/quiz_play.dart',
    );
    await reporter.record('framework', stack);
    await reporter.record('framework', stack);
    await reporter.record('sensitive text', stack);
    expect(sent, hasLength(1));
    expect(sent.first, {
      'event': 'framework',
      'platform': 'android',
      'area': 'quiz',
    });
    final reopened = Diagnostics(client, url);
    await reopened.record('native_crash', null);
    expect(sent, hasLength(3));
    expect(sent[1], sent.first);
    expect(sent[2]['event'], 'native_crash');
  });

  test('AI code mapping ignores raw details, preserves admin login and distinguishes limits', () async {
    final s = AdminServer();
    var code = 'AI_CREDENTIALS';
    final site = QuizSite(
      MockClient((request) async {
        if (request.url.path == '/api/admin/login') return s.respond(request);
        expect(request.headers['cookie'], startsWith('admin_session='));
        return http.Response(
          jsonEncode({'code': code, 'error': 'raw private details'}),
          code == 'AI_CREDENTIALS' ? 502 : 429,
          headers: {'retry-after': '21'},
        );
      }),
      baseUrl: s.site.origin.toString(),
    );
    await site.loginAdmin('tester', 'test-only');
    for (final pair in [
      ('AI_CREDENTIALS', 'rejected'),
      ('AI_BUSY', '21s'),
      ('RATE_LIMIT', 'Too many requests'),
    ]) {
      code = pair.$1;
      await expectLater(
        site.api('/api/admin/ai/math', data: {}),
        throwsA(
          isA<SiteError>()
              .having((e) => e.message, 'mapped', contains(pair.$2))
              .having((e) => e.message, 'private', isNot(contains('raw'))),
        ),
      );
    }
  });
}
