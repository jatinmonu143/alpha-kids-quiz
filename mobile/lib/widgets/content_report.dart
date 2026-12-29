import 'package:material_ui/material_ui.dart';

import '../core/quiz_site.dart';
import '../core/quiz_theme.dart';

class ContentReport extends StatefulWidget {
  const ContentReport({
    super.key,
    required this.site,
    required this.id,
    this.passage = false,
  });
  final QuizSite site;
  final String id;
  final bool passage;
  @override
  State<ContentReport> createState() => _ContentReportState();
}

class _ContentReportState extends State<ContentReport> {
  bool _busy = false;
  String? _sent;
  Future<void> _report() async {
    final id = widget.id;
    final passage = widget.passage;
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) => SimpleDialog(
        title: const Text('What is wrong?'),
        children: [
          for (final entry in const {
            'unsafe': 'Scary or unsafe',
            'personal': 'Personal information',
            'incorrect': 'Incorrect answer',
            'other': 'Something else',
          }.entries)
            SimpleDialogOption(
              onPressed: () => Navigator.pop(ctx, entry.key),
              child: Text(entry.value),
            ),
          SimpleDialogOption(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
        ],
      ),
    );
    if (reason == null || !mounted) return;
    setState(() => _busy = true);
    String message;
    try {
      final data = await widget.site.api(
        '/api/content-report',
        data: {
          'kind': passage ? 'passage' : 'question',
          'id': id,
          'reason': reason,
        },
      );
      if (data['ok'] != true) throw const FormatException();
      _sent = id;
      message = 'Thank you. Your report was sent for review.';
    } catch (_) {
      message = 'Couldn’t send your report. Please try again later.';
    }
    if (!mounted) return;
    setState(() => _busy = false);
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) => TextButton.icon(
    onPressed: _busy || _sent == widget.id ? null : _report,
    icon: const Icon(Icons.flag_outlined, color: Colors.white),
    label: Text(
      _sent == widget.id
          ? 'Report sent'
          : widget.passage
          ? 'Report story'
          : 'Report question',
      style: QuizTheme.body,
    ),
  );
}
