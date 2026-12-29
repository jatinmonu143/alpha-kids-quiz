import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

/// First-party, opt-in diagnostics. Never serialize exception messages, stacks,
/// routes, cookies, user IDs, URLs or input. Only fixed categories leave the app.
class Diagnostics {
  Diagnostics(this.client, this.origin);

  final http.Client client;
  final Uri origin;
  static const _channel = MethodChannel('com.alphakidsquiz.mobile/diagnostics');
  static const _events = {'framework', 'uncaught', 'native_crash', 'hang'};
  static const _areas = {
    'admin',
    'auth',
    'educator',
    'tests',
    'quiz',
    'reading',
    'questions',
    'other',
  };
  String get _key => 'diagnostics_v1_${origin.origin}';
  Future<void> _pending = Future.value();
  int _sent = 0;
  final _seen = <String>{};
  bool _offline = false;

  void install() {
    final previous = FlutterError.onError;
    FlutterError.onError = (details) {
      previous?.call(details);
      unawaited(record('framework', details.stack));
    };
    final platform = PlatformDispatcher.instance;
    final prior = platform.onError;
    platform.onError = (error, stack) {
      unawaited(record('uncaught', stack));
      return prior?.call(error, stack) ?? false;
    };
    unawaited(_start());
  }

  Future<void> _start() async {
    await _enqueue(null);
    try {
      _channel.setMethodCallHandler((call) async {
        if (call.method == 'exit' &&
            (call.arguments == 'native_crash' || call.arguments == 'hang')) {
          await record(call.arguments as String, null);
        }
      });
      final events = await _channel.invokeListMethod<String>('previousExits');
      for (final event in events ?? const <String>[]) {
        if (event == 'native_crash' || event == 'hang') {
          await record(event, null);
        }
      }
    } catch (_) {
      // Operating-system exit history is optional.
    }
  }

  Future<void> record(String kind, StackTrace? stack) async {
    if (!_events.contains(kind)) return;
    final feature = RegExp(r'package:alpha_kids_quiz/features/([a-z]+)/')
        .firstMatch(stack?.toString() ?? '')
        ?.group(1);
    final area = _areas.contains(feature) ? feature! : 'other';
    final event = '$kind/$area';
    if (_seen.length >= 6 || !_seen.add(event)) return;
    await _enqueue(event);
  }

  Future<void> _enqueue(String? event) {
    _pending = _pending.then((_) => _flush(event)).catchError((Object _) {});
    return _pending;
  }

  Future<void> _flush(String? event) async {
    final prefs = await SharedPreferences.getInstance();
    final queue = (prefs.getStringList(_key) ?? []).toSet();
    if (event != null) queue.add(event);
    final entries = queue
        .where((item) {
          final fields = item.split('/');
          return fields.length == 2 &&
              _events.contains(fields.first) &&
              _areas.contains(fields.last);
        })
        .take(6)
        .toList();
    await prefs.setStringList(_key, entries);
    while (entries.isNotEmpty && !_offline && _sent < 6) {
      final fields = entries.first.split('/');
      final request = http.Request('POST', origin.resolve('/api/diagnostics'))
        ..followRedirects = false
        ..headers['Content-Type'] = 'application/json'
        ..body = jsonEncode({
          'platform': defaultTargetPlatform == TargetPlatform.iOS
              ? 'ios'
              : 'android',
          'event': fields.first,
          'area': fields.last,
        });
      _sent++;
      try {
        final result = await client
            .send(request)
            .then(http.Response.fromStream)
            .timeout(const Duration(seconds: 5));
        if (result.statusCode == 429 || result.statusCode >= 500) {
          _offline = true;
          return;
        }
        entries.removeAt(0);
        await prefs.setStringList(_key, entries);
      } catch (_) {
        _offline = true;
      }
    }
  }
}
