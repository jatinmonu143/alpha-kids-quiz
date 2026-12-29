import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'admin_test.dart' show AdminServer, example;
import 'educator_test.dart' show SchoolServer, portalCookie;
import 'quiz_test.dart' show Server, tap, advance;

class GuestServer extends Server {
  final reports = <Map>[];
  @override
  Future<http.Response> respond(http.Request request) async {
    expect(request.headers['cookie'], isNull);
    if (request.url.path == '/api/quiz/questions') {
      return http.Response(
        jsonEncode({
          'questions': [example],
        }),
        200,
      );
    }
    if (request.url.path == '/api/content-report') {
      reports.add(jsonDecode(request.body));
      return http.Response('{"ok":true}', 200);
    }
    expect(request.method, 'GET');
    return super.respond(request);
  }
}

class FamilyServer extends SchoolServer {
  bool exists = false;
  final actions = <String>[];
  @override
  Future<http.Response> respond(http.Request r) async {
    if (r.url.path != '/api/educator/children') return super.respond(r);
    expect(r.headers['cookie'], 'educator_session=$portalCookie');
    const child = {
      'id': 'kid',
      'name': 'Otter 655',
      'profileCode': '1234567890',
      'stars': 10,
      'level': 1,
    };
    if (r.method == 'GET') {
      return http.Response(
        jsonEncode({
          'verified': true,
          'consentPolicy': 'family-v1',
          'children': [if (exists) child],
        }),
        200,
      );
    }
    final body = jsonDecode(r.body);
    expect(body.containsKey('email'), false);
    actions.add(body['action']);
    if (body['action'] == 'create') {
      expect(body['consent'], true);
      expect(body['policy'], 'family-v1');
      exists = true;
    } else {
      expect(body['id'], 'kid');
      if (body['action'] == 'remove') {
        expect(body['confirmation'], 'DELETE');
        exists = false;
      }
    }
    return http.Response(
      jsonEncode({'ok': true, 'child': child, if (exists) 'pin': '908712'}),
      200,
    );
  }
}

class ReviewServer extends AdminServer {
  @override
  Future<http.Response> respond(http.Request r) async {
    if (r.url.path != '/api/admin/review') return super.respond(r);
    expect(r.headers['cookie'], startsWith('admin_session='));
    if (r.method == 'GET') {
      return http.Response(
        jsonEncode({
          'items': [
            if (!approved)
              {...example, 'state': 'pending', 'reports': [], 'revision': 3},
          ],
        }),
        200,
      );
    }
    expect(jsonDecode(r.body), {
      'kind': 'question',
      'id': 'q1',
      'revision': 3,
      'state': 'approved',
    });
    approved = true;
    return http.Response('{"ok":true}', 200);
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
  test(
    'leaving adult controls discards a late admin or parent login',
    () async {
      final site = AdminServer().site;
      final login = site.loginAdmin('tester', 'test-only');
      final parent = site.signInEducator('amy@example.test', '12345678');
      site.lockAdults();
      await login;
      expect(await parent, isFalse);
      expect(await site.adminSummary(), isNull);
      expect(site.educator, isNull);
    },
  );
  testWidgets(
    'guest practice sends only an anonymous category report, never a score',
    (t) async {
      final server = GuestServer();
      await server.show(t);
      await tap(t, find.bySemanticsLabel('Play Math'));
      expect(find.textContaining('Google'), findsNothing);
      await tap(t, find.text('PLAY AS GUEST'));
      expect(find.byType(TextField), findsNothing);
      await tap(t, find.text('START'));
      await tap(t, find.text('Report question'), settle: false);
      await t.pump(const Duration(milliseconds: 450));
      await tap(t, find.text('Scary or unsafe'), settle: false);
      await t.pump(const Duration(milliseconds: 450));
      expect(server.reports.single, {
        'id': 'q1',
        'kind': 'question',
        'reason': 'unsafe',
      });
      await tap(t, find.text('9'), settle: false);
      await advance(t);
      expect(find.textContaining('Progress not saved'), findsOneWidget);
      expect(server.submissions, isEmpty);
      expect(server.pages, isEmpty);
    },
    variant: platforms,
  );
  testWidgets('cancelled or incorrect adult checks keep the child on Home', (
    t,
  ) async {
    final server = Server();
    await server.show(t);
    for (final label in ['Cancel', 'Continue']) {
      await tap(t, find.text('EDUCATOR'));
      await tap(t, find.text(label));
      expect(find.text('Teacher/Parent Login'), findsNothing);
      expect(find.text('Learn. Play. Level Up.'), findsOneWidget);
    }
  }, variant: platforms);
  testWidgets(
    'consent, one-time PIN and parent withdrawal work on a small screen',
    (t) async {
      final server = FamilyServer();
      await server.portal(t, size: const Size(320, 660));
      await tap(t, find.text('CHILD PROFILES'));
      await tap(t, find.byType(Checkbox));
      await tap(t, find.text('CREATE PROFILE'));
      expect(find.textContaining('908712'), findsOneWidget);
      await tap(t, find.text('Done'));
      expect(find.textContaining('908712'), findsNothing);
      await tap(t, find.text('RESET PIN'));
      await tap(t, find.text('Reset PIN'));
      await tap(t, find.text('Done'));
      await tap(t, find.text('DELETE PROFILE'));
      await tap(t, find.text('Delete permanently'));
      expect(find.text('Otter 655'), findsNothing);
      expect(server.actions, ['create', 'reset', 'remove']);
      expect(t.takeException(), isNull);
    },
    variant: platforms,
  );
  testWidgets('admin approval sends the reviewed revision', (t) async {
    final server = ReviewServer();
    await server.enterAdmin(t, size: const Size(320, 660));
    await tap(t, find.text('REVIEW CONTENT'));
    await tap(t, find.text('APPROVE'));
    expect(server.approved, false);
    await tap(t, find.text('Approve'));
    expect(server.approved, true);
    expect(find.text('No items in this queue.'), findsOneWidget);
  }, variant: platforms);
}
