import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

import 'app_links.dart';

const productionOrigin = 'https://$appLinkHost';

/// Only public build settings belong in the mobile application.
class Deployment {
  Deployment(this.name, String url) : origin = Uri.parse(url) {
    final local = const [
      'localhost',
      '127.0.0.1',
      '10.0.2.2',
      '::1',
    ].contains(origin.host);
    if (!const ['staging', 'production', 'development'].contains(name) ||
        origin.host.isEmpty ||
        origin.userInfo.isNotEmpty ||
        origin.hasQuery ||
        origin.hasFragment ||
        (origin.path.isNotEmpty && origin.path != '/') ||
        !(origin.scheme == 'https' ||
            (kDebugMode && local && origin.scheme == 'http')) ||
        (name == 'development' && !kDebugMode) ||
        (name == 'production' && origin.origin != productionOrigin) ||
        (name != 'production' &&
            origin.host.replaceFirst(RegExp(r'\.$'), '') == appLinkHost)) {
      throw ArgumentError('Check APP_ENV and API_BASE_URL for this build.');
    }
  }

  factory Deployment.current() {
    const url = String.fromEnvironment(
      'API_BASE_URL',
      defaultValue: productionOrigin,
    );
    const name = String.fromEnvironment(
      'APP_ENV',
      defaultValue: kDebugMode && url != productionOrigin
          ? 'development'
          : 'production',
    );
    return Deployment(name, url);
  }

  final String name;
  final Uri origin;
}

/// Check the backend with a credential-free request before sending a cached
/// session, email address, diagnostic or answer to a hosted deployment.
class DeploymentClient extends http.BaseClient {
  DeploymentClient(this.inner, this.deployment);
  final http.Client inner;
  final Deployment deployment;
  Future<void>? _ready;

  Future<void> _probe() async {
    final request =
        http.Request('GET', deployment.origin.resolve('/api/health'))
          ..followRedirects = false
          ..headers['Cache-Control'] = 'no-store';
    final response = await inner
        .send(request)
        .then(http.Response.fromStream)
        .timeout(const Duration(seconds: 8));
    if (response.statusCode != 200 ||
        response.headers['x-akq-environment'] != deployment.name ||
        jsonDecode(response.body)['ok'] != true) {
      throw http.ClientException('The selected service is unavailable.');
    }
  }

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    if (request.url.origin != deployment.origin.origin ||
        request.url.userInfo.isNotEmpty ||
        !request.url.path.startsWith('/api/')) {
      throw http.ClientException('Unexpected service address.');
    }
    request.followRedirects = false;
    if (deployment.name != 'development') {
      try {
        await (_ready ??= _probe());
      } catch (_) {
        _ready = null;
        rethrow;
      }
      request.headers['X-AKQ-Environment'] = deployment.name;
    }
    return inner.send(request);
  }

  @override
  void close() => inner.close();
}
