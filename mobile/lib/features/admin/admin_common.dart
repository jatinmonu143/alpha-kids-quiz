import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';

typedef Json = Map<String, dynamic>;
const danger = Color(0xffd8274d);
const difficulties = ['Easy', 'Medium', 'Hard'];

abstract class AdminState<T extends StatefulWidget> extends State<T> {
  bool busy = false;
  String? error;

  Future<void> run(
    Future<void> Function() action, {
    bool notify = false,
  }) async {
    if (busy || !mounted) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await action();
    } on SiteError catch (e) {
      if (!mounted) return;
      error = e.message;
      if (e.status == 401 &&
          ModalRoute.of(context)?.settings.name != '/admin') {
        Navigator.of(context)
            .popUntil((r) => r.settings.name == '/admin' || r.isFirst);
        message(e.message);
        return;
      }
    } on TimeoutException {
      error = 'The server is taking a while. Refresh before retrying a save.';
    } catch (_) {
      error =
          'Couldn’t confirm the request. Check your connection and refresh.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
    if (notify && error != null && mounted) message(error!);
  }

  void message(String text) {
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(text)));
  }

  Future<bool> confirm(
    String title,
    String description,
    String action, {
    bool destructive = false,
  }) async =>
      await showDialog<bool>(
        context: context,
        builder: (dialog) => AlertDialog(
          title: Text(title),
          content: Text(description),
          scrollable: true,
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialog, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              style: destructive
                  ? FilledButton.styleFrom(backgroundColor: danger)
                  : null,
              onPressed: () => Navigator.pop(dialog, true),
              child: Text(action),
            ),
          ],
        ),
      ) ??
      false;

  Future<bool> edit(Widget screen) async =>
      await Navigator.of(context)
          .push<bool>(MaterialPageRoute(builder: (_) => screen)) ??
      false;

  Widget listPage({
    required String title,
    required Future<void> Function() refresh,
    required List<Widget> children,
  }) => LearningPage(
    title: title,
    onRefresh: refresh,
    trailing: IconButton(
      onPressed: busy ? null : refresh,
      tooltip: 'Refresh',
      icon: const Icon(Icons.refresh),
    ),
    children: [
      if (busy) const LinearProgressIndicator(),
      if (error != null)
        QuizCard(
          child: Column(
            spacing: 10,
            children: [
              Text(error!, style: QuizTheme.body),
              QuizButton(
                compact: true,
                label: 'Refresh list',
                onPressed: refresh,
              ),
            ],
          ),
        ),
      AbsorbPointer(
        absorbing: busy,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: 14,
          children: children,
        ),
      ),
    ],
  );
}

class AdminRow extends StatelessWidget {
  const AdminRow({super.key, required this.children, required this.actions});
  final List<Widget> children, actions;

  @override
  Widget build(BuildContext context) => QuizCard(
    padding: const EdgeInsets.all(16),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 8,
      children: [
        ...children,
        Wrap(
          spacing: 8,
          runSpacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: actions,
        ),
      ],
    ),
  );
}
