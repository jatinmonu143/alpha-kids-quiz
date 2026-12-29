import 'package:alpha_kids_quiz/core/deployment.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

void main() {
  const stage = 'https://staging.example.test';
  test(
    'staging never falls back to the live site and release targets are pinned',
    () {
      for (final url in [
        productionOrigin,
        '$productionOrigin.',
        '',
        'http://staging.example.test',
        '$stage/login',
        '$stage?a=1',
      ]) {
        expect(() => Deployment('staging', url), throwsArgumentError);
      }
      expect(() => Deployment('production', stage), throwsArgumentError);
      expect(
        Deployment('staging', 'http://10.0.2.2:3400').origin.host,
        '10.0.2.2',
      );
      expect(
        Deployment('production', productionOrigin).origin.host,
        'alpha-kids-quiz.vercel.app',
      );
    },
  );

  test(
    'wrong backend receives no credentials and probe failure can recover',
    () async {
      var probes = 0;
      var sends = 0;
      final client = DeploymentClient(
        MockClient((r) async {
          expect(r.followRedirects, false);
          if (r.url.path == '/api/health') {
            expect(r.headers['Cookie'], isNull);
            expect(r.body, isEmpty);
            return http.Response(
              '{"ok":true}',
              200,
              headers: {
                'x-akq-environment': ++probes == 1 ? 'production' : 'staging',
              },
            );
          }
          sends++;
          expect(r.headers['X-AKQ-Environment'], 'staging');
          return http.Response('{}', 200);
        }),
        Deployment('staging', stage),
      );
      Future<http.Response> post() => client.post(
        Uri.parse('$stage/api/auth/email'),
        headers: {'Cookie': 'test'},
        body: 'fixture',
      );
      await expectLater(post(), throwsA(isA<http.ClientException>()));
      expect(sends, 0);
      await Future.wait([post(), post()]);
      expect(probes, 2);
      expect(sends, 2);
      await expectLater(
        client.get(Uri.parse('$productionOrigin/api/policies')),
        throwsA(isA<http.ClientException>()),
      );
      expect(sends, 2);
    },
  );
}
