import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/quiz_card.dart';
import '../../widgets/quiz_button.dart';
import '../privacy/privacy_screen.dart';
import '../quiz/quiz_field.dart';

class FamilyScreen extends StatefulWidget {
  const FamilyScreen({super.key, required this.site});
  final QuizSite site;
  @override
  State<FamilyScreen> createState() => _FamilyScreenState();
}

class _FamilyScreenState extends State<FamilyScreen> {
  static const _path = '/api/educator/children';
  Map<String, dynamic>? _data;
  bool _busy = false;
  String? _error;
  bool _consent = false;
  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load({String? action, Map<String, dynamic>? child}) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (action != null) {
        final response = await widget.site.api(
          _path,
          data: {
            'action': action,
            if (child != null) 'id': child['id'],
            if (action == 'create') ...{
              'policy': _data!['consentPolicy'],
              'consent': _consent,
            },
            if (action == 'remove') 'confirmation': 'DELETE',
          },
        );
        if (response['ok'] != true) {
          throw const SiteError('Refresh to check this change.');
        }
        _consent = false;
        if (action == 'remove' || action == 'reset') {
          await widget.site.forgetChild(child!['id']);
        }
        if (!mounted) return;
        if (response['pin'] != null) {
          final account = response['child'] ?? child;
          await showDialog<void>(
            context: context,
            barrierDismissible: false,
            builder: (ctx) => AlertDialog(
              scrollable: true,
              title: Text(account['name']),
              content: Text(
                "Profile code   ${account['profileCode']}\nPIN   ${response['pin']}\n\nKeep these private. The PIN is shown once. You can reset it here later.",
              ),
              actions: [
                FilledButton(
                  onPressed: () => Navigator.pop(ctx),
                  child: const Text('Done'),
                ),
              ],
            ),
          );
        }
        _data = null;
      }
      _data = await widget.site.api(_path);
    } on SiteError catch (e) {
      _error = e.message;
    } catch (_) {
      _error = 'Could not confirm the change. Refresh before trying again.';
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _confirm(Map<String, dynamic> child, bool deleting) async {
    final approved = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        scrollable: true,
        title: Text(deleting ? "Delete ${child['name']}?" : 'Reset PIN?'),
        content: Text(
          deleting
              ? 'Withdraw consent and permanently delete this profile, sessions, attempts, rewards and linked test reports. This cannot be undone.'
              : 'The current PIN will stop working and all devices will be signed out.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(deleting ? 'Delete permanently' : 'Reset PIN'),
          ),
        ],
      ),
    );
    if (approved == true && mounted) {
      await _load(action: deleting ? 'remove' : 'reset', child: child);
    }
  }

  @override
  Widget build(BuildContext context) => LearningPage(
    title: 'Child profiles',
    onRefresh: () => _load(),
    children: [
      if (_busy && _data == null) const LinearProgressIndicator(),
      if (_error != null) ...[
        Text(_error!, style: QuizTheme.body),
        QuizButton(label: 'Refresh', onPressed: () => _load()),
      ],
      if (_data != null) ...[
        if (_data!['verified'] != true)
          const QuizCard(
            child: Text(
              'Before creating a profile, ask the administrator to verify your guardian status and review your consent. No child details are needed here.',
              style: QuizTheme.body,
            ),
          ),
        for (final row in _data!['children'])
          QuizCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 10,
              children: [
                Text(row['name'], style: QuizTheme.heading),
                Text(
                  "Profile code  ${row['profileCode']}\nLevel ${row['level']} · ${row['stars']} stars",
                  style: QuizTheme.body,
                ),
                if (_data!['verified'] == true)
                  QuizButton(
                    label: 'Reset PIN',
                    onPressed: _busy ? null : () => _confirm(row, false),
                  ),
                QuizButton(
                  label: 'Delete profile',
                  color: const Color(0xffbe264c),
                  onPressed: _busy ? null : () => _confirm(row, true),
                ),
              ],
            ),
          ),
        if (_data!['verified'] == true)
          QuizCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 12,
              children: [
                const Text('Create a child profile', style: QuizTheme.heading),
                const Text(
                  'We assign an animal nickname and link it to your account. We save progress, rewards and attempts. Test creators can see the nickname, scores and answers. The leaderboard uses separate aliases. Delete the profile here to withdraw consent. Guest practice requires no profile.',
                  style: QuizTheme.body,
                ),
                TextButton(
                  onPressed: () => Navigator.push<void>(
                    context,
                    MaterialPageRoute(
                      builder: (_) => PolicyScreen(
                        site: widget.site,
                        kind: 'privacy',
                        readOnly: true,
                      ),
                    ),
                  ),
                  child: const Text(
                    'Read the privacy policy',
                    style: QuizTheme.body,
                  ),
                ),
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  checkColor: ink,
                  activeColor: Colors.white,
                  value: _consent,
                  onChanged: _busy
                      ? null
                      : (v) => setState(() => _consent = v == true),
                  title: const Text(
                    'I am the parent or legal guardian and consent to this use of my child’s information.',
                    style: QuizTheme.body,
                  ),
                ),
                QuizButton(
                  label: 'Create profile',
                  onPressed: _busy || !_consent
                      ? null
                      : () => _load(action: 'create'),
                ),
              ],
            ),
          ),
      ],
    ],
  );
}
