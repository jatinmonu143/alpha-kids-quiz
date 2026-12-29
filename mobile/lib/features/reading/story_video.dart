import 'package:flutter/foundation.dart' show kDebugMode;

import '../auth/adult_gate.dart';

import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_wkwebview/webview_flutter_wkwebview.dart';

import '../../core/quiz_theme.dart';

// Device builds stay text-only until the operator has completed the
// child-directed YouTube review. Debug builds exercise the gated player.
const storyVideosEnabled = bool.fromEnvironment(
  'ENABLE_STORY_VIDEO',
  defaultValue: kDebugMode,
);
Uri? videoEmbed(String? id) {
  if (id == null || !RegExp(r'^[a-zA-Z0-9_-]{11}$').hasMatch(id)) return null;
  return Uri.https('www.youtube-nocookie.com', '/embed/$id', {
    'playsinline': '1',
    'rel': '0',
  });
}

Uri? videoCreditLink(String? value) {
  final url = Uri.tryParse(value?.trim() ?? '');
  return url != null &&
          url.scheme == 'https' &&
          url.host.isNotEmpty &&
          url.userInfo.isEmpty
      ? url
      : null;
}

class StoryVideo extends StatefulWidget {
  const StoryVideo({
    super.key,
    required this.embed,
    required this.openPage,
    this.credit,
    this.creditUrl,
  });
  final Uri embed;
  final String? credit, creditUrl;
  final Future<bool> Function(Uri) openPage;

  @override
  State<StoryVideo> createState() => _StoryVideoState();
}

class _StoryVideoState extends State<StoryVideo> {
  WebViewController? _controller;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final platform = WebViewPlatform.instance;
      if (platform == null) {
        _failed = true;
        return;
      }
      final params = platform is WebKitWebViewPlatform
          ? WebKitWebViewControllerCreationParams(
              allowsInlineMediaPlayback: true,
            )
          : const PlatformWebViewControllerCreationParams();
      final player = WebViewController.fromPlatformCreationParams(params);
      await player.setJavaScriptMode(JavaScriptMode.unrestricted);
      await player.setNavigationDelegate(
        NavigationDelegate(
          onWebResourceError: (error) {
            if (mounted && error.isForMainFrame == true) {
              setState(() => _failed = true);
            }
          },
          onNavigationRequest: (request) {
            if (!request.isMainFrame) return NavigationDecision.navigate;
            final uri = Uri.tryParse(request.url);
            if (uri != null &&
                uri.scheme == "https" &&
                uri.host.isNotEmpty &&
                uri.origin == widget.embed.origin &&
                uri.path == widget.embed.path) {
              return NavigationDecision.navigate;
            }
            return NavigationDecision.prevent;
          },
        ),
      );
      if (!mounted) return;
      setState(() => _controller = player);
      // YouTube requires the app identity for direct WebView embeds. No
      // Next.js cookies, injected scripts or account details are used here.
      await player.loadRequest(
        widget.embed,
        headers: {'Referer': 'https://com.alphakidsquiz.mobile/'},
      );
    } catch (_) {
      if (mounted) setState(() => _failed = true);
    }
  }

  Future<void> _open(Uri url) async {
    if (!await adultGate(context, 'Leave the app and open ${url.host}?') ||
        !mounted) {
      return;
    }
    try {
      if (await widget.openPage(url)) return;
    } catch (_) {
      // The passage and quiz remain available if a browser cannot be opened.
    }
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Could not open this link.')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final credit = widget.credit?.trim() ?? '';
    final link = videoCreditLink(widget.creditUrl);
    final watch = Uri.https('www.youtube.com', '/watch', {
      'v': widget.embed.pathSegments.last,
    });
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 8,
      children: [
        LayoutBuilder(
          builder: (context, size) {
            if (_failed || size.maxWidth < 200) {
              return const Text(
                'The video can’t play here. Open it on YouTube or read the text.',
                style: QuizTheme.body,
              );
            }
            return SizedBox(
              height: math.max(200, size.maxWidth * 9 / 16),
              child: _controller == null
                  ? const Center(child: CircularProgressIndicator())
                  : WebViewWidget(controller: _controller!),
            );
          },
        ),
        if (credit.isNotEmpty)
          if (link == null)
            Text('Video credit: $credit', style: QuizTheme.body)
          else
            TextButton(
              onPressed: () => _open(link),
              child: Text(
                'Video credit: $credit',
                style: QuizTheme.body.copyWith(
                  decoration: TextDecoration.underline,
                ),
              ),
            ),
        OutlinedButton.icon(
          onPressed: () => _open(watch),
          icon: const Icon(Icons.open_in_new, size: 18),
          label: const Text('Open in YouTube'),
          style: OutlinedButton.styleFrom(foregroundColor: Colors.white),
        ),
      ],
    );
  }
}
