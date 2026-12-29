import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'quiz_test.dart' show unlock, enterEmail, Server, tap, session;

class PrivacyServer extends Server {
  final token = 'e' * 64;
  bool expired = false;
  String? removed;
  @override
  Future<http.Response> respond(http.Request r) async {
    if (r.url.path.startsWith('/api/account') ||
        r.url.path == '/api/policies') {
      expect(r.headers['cookie'], isNull);
      expect(r.url.query, isEmpty);
    }
    switch (r.url.path) {
      case '/api/policies':
        return http.Response(
          jsonEncode({
            'privacy': {
              'sections': [
                ['Student profiles', 'Private records'],
              ],
            },
            'terms': {
              'sections': [
                ['Using AlphaKidsQuiz', 'Play fairly'],
              ],
            },
            'privacyEmail': 'help@example.test',
          }),
          200,
        );
      case '/api/auth/email':
        expect(r.headers['cookie'], isNull);
        final body = jsonDecode(r.body);
        expect(body['purpose'], 'delete');
        if (body['code'] == null) return http.Response('{"ok":true}', 200);
        expect(body['code'], '12345678');
        return http.Response(
          jsonEncode({'email': 'amy@example.test', 'token': token}),
          200,
        );
      case '/api/account':
        expect(r.method, 'DELETE');
        expect(r.headers['authorization'], 'Bearer $token');
        expect(jsonDecode(r.body)['confirmation'], 'DELETE');
        expect(jsonDecode(r.body)['email'], 'amy@example.test');
        if (expired) return http.Response('', 401);
        removed = jsonDecode(r.body)['scope'];
        return http.Response(
          jsonEncode({
            'ok': true,
            'found': true,
            if (removed == 'student') 'studentId': 'abc',
          }),
          200,
        );
    }
    return super.respond(r);
  }
}

void main() {
  final platforms = TargetPlatformVariant(<TargetPlatform>{
    TargetPlatform.android,
    TargetPlatform.iOS,
  });
  setUp(() {
    FlutterSecureStorage.setMockInitialValues({
      'kid_session_https://quiz.example.org': session,
    });
    SharedPreferences.setMockInitialValues({
      'best_abc_Math_4': 80,
      'best_other_Math_4': 100,
    });
  });

  testWidgets(
    'policy text, cancelled verification, explicit student deletion and scoped local cleanup',
    (t) async {
      final server = PrivacyServer();
      await server.show(t, size: const Size(320, 660));
      await tap(t, find.text('Privacy Policy'));
      expect(find.text('Private records'), findsOneWidget);
      await tap(t, find.text('DELETE ACCOUNT'));
      await unlock(t);
      await tap(t, find.text('VERIFY EMAIL'));
      await t.pageBack();
      await t.pumpAndSettle();
      expect(find.text('CHOOSE STUDENT'), findsNothing);
      await tap(t, find.text('VERIFY EMAIL'));
      await enterEmail(t);
      await tap(t, find.text('CHOOSE STUDENT'));
      await t.enterText(find.byType(TextField), 'delete');
      await tap(t, find.text('DELETE STUDENT PROFILE'));
      expect(server.removed, isNull);
      await t.enterText(find.byType(TextField), 'DELETE');
      await tap(t, find.text('DELETE STUDENT PROFILE'));
      expect(server.removed, 'student');
      expect(server.site.student, isNull);
      expect(find.text('Your selected profile was deleted.'), findsOneWidget);
      final prefs = await SharedPreferences.getInstance();
      expect(prefs.getInt('best_abc_Math_4'), isNull);
      expect(prefs.getInt('best_other_Math_4'), 100);
      await tap(t, find.text('HOME'));
      expect(server.site.student, isNull);
      expect(server.pages, isEmpty);
    },
    variant: platforms,
  );

  testWidgets(
    'teacher or parent removal requires renewed verification after expiry and leaves student signed in',
    (t) async {
      final server = PrivacyServer()..expired = true;
      await server.show(t);
      await tap(t, find.text('Terms and Conditions'));
      expect(find.text('Play fairly'), findsOneWidget);
      await tap(t, find.text('DELETE ACCOUNT'));
      await unlock(t);
      for (final expired in [true, false]) {
        server.expired = expired;
        await tap(t, find.text('VERIFY EMAIL'));
        await enterEmail(t);
        await tap(t, find.text('CHOOSE EDUCATOR'));
        await t.enterText(find.byType(TextField), 'DELETE');
        await tap(t, find.text('DELETE EDUCATOR PROFILE'));
        if (expired) {
          expect(server.removed, isNull);
          expect(
            find.textContaining('verify your email again'),
            findsOneWidget,
          );
        }
      }
      expect(server.removed, 'educator');
      expect(server.site.student?.id, 'abc');
    },
    variant: platforms,
  );
}
