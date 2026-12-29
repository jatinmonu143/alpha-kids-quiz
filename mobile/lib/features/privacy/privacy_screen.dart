import 'package:material_ui/material_ui.dart';

import '../quiz/quiz_field.dart' show ink;
import '../auth/email_screen.dart';
import '../auth/adult_gate.dart';
import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';

class PolicyScreen extends StatefulWidget {
  const PolicyScreen({
    super.key,
    required this.site,
    required this.kind,
    this.readOnly = false,
  });
  final bool readOnly;
  final QuizSite site;
  final String kind;

  @override
  State<PolicyScreen> createState() => _PolicyScreenState();
}

class _PolicyScreenState extends State<PolicyScreen> {
  late var _policies = widget.site.api('/api/policies');

  @override
  Widget build(BuildContext context) => FutureBuilder(
    future: _policies,
    builder: (context, snapshot) {
      final data = snapshot.data;
      final sections = data?[widget.kind]?['sections'];
      final email = data?['privacyEmail'];
      return LearningPage(
        title: widget.kind == 'privacy'
            ? 'Privacy Policy'
            : 'Terms and Conditions',
        children: [
          if (snapshot.connectionState != ConnectionState.done)
            const Center(child: CircularProgressIndicator(color: Colors.white))
          else if (sections is! List) ...[
            const Text(
              'Couldn’t load this page. Check your connection.',
              style: QuizTheme.body,
            ),
            QuizButton(
              label: 'Retry',
              onPressed: () => setState(() {
                _policies = widget.site.api('/api/policies');
              }),
            ),
          ] else ...[
            for (final section in sections)
              QuizCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  spacing: 8,
                  children: [
                    Text(section[0], style: QuizTheme.heading),
                    Text(section[1], style: QuizTheme.body),
                  ],
                ),
              ),
            if (email is String && email.isNotEmpty)
              SelectableText(email, style: QuizTheme.body),
          ],
          if (!widget.readOnly)
            QuizButton(
              label: 'Delete account',
              color: ink,
              onPressed: () async {
                if (!await adultGate(context, 'Open account deletion.') ||
                    !context.mounted) {
                  return;
                }
                Navigator.of(context).pushReplacement<void, void>(
                  MaterialPageRoute(
                    builder: (_) => DeleteAccountScreen(site: widget.site),
                  ),
                );
              },
            ),
        ],
      );
    },
  );
}

class DeleteAccountScreen extends StatefulWidget {
  const DeleteAccountScreen({super.key, required this.site});
  final QuizSite site;

  @override
  State<DeleteAccountScreen> createState() => _DeleteAccountScreenState();
}

class _DeleteAccountScreenState extends State<DeleteAccountScreen> {
  final _confirmation = TextEditingController();
  DeletionGrant? _grant;
  bool? _student;
  bool _busy = false;
  bool? _deleted;
  String? _error;

  @override
  void dispose() {
    _confirmation.dispose();
    super.dispose();
  }

  Future<void> _run({bool deleting = false}) async {
    if (_busy) return;
    setState(() {
      _error = null;
      _busy = true;
    });
    try {
      if (deleting) {
        _deleted = await widget.site.deleteProfile(
          _grant!,
          isStudent: _student!,
          confirmation: _confirmation.text,
        );
        _grant = null;
      } else {
        _student = null;
        _confirmation.clear();
        _grant = null;
        _grant = await Navigator.of(context).push<DeletionGrant>(
          MaterialPageRoute(
            builder: (_) => EmailScreen(site: widget.site, deleting: true),
          ),
        );
      }
    } on SiteError catch (e) {
      _error = e.message;
      if (e.status == 401) _grant = null;
    } catch (_) {
      _error = deleting
          ? 'Couldn’t confirm deletion. Verify again and retry.'
          : 'Couldn’t verify this email. Please try again.';
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !_busy,
    child: LearningPage(
      title: 'Delete account',
      width: 520,
      onBack: _busy ? () {} : null,
      children: [
        if (_deleted != null) ...[
          Text(
            _deleted!
                ? 'Your selected profile was deleted.'
                : 'No matching profile was found. Nothing was deleted.',
            style: QuizTheme.heading,
          ),
          QuizButton(
            label: 'Home',
            onPressed: () => Navigator.of(context).pop(),
          ),
        ] else ...[
          const Text(
            'Parents can delete one child from Child profiles in the parent portal. To delete an adult account or an older email-based student account, verify the account email below.',
            style: QuizTheme.body,
          ),
          if (_grant != null)
            Text(
              'Verified as ${_grant!.email}. Confirm within five minutes.',
              style: QuizTheme.heading,
            ),
          for (final student in [true, false])
            QuizCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: 10,
                children: [
                  Text(
                    student ? 'Student' : 'Teacher or parent',
                    style: QuizTheme.heading,
                  ),
                  Text(
                    student
                        ? 'Delete your profile, sessions, quiz history, rewards, linked leaderboard scores and test reports. Guest records and downloaded files stay separate.'
                        : 'Also permanently delete all child profiles you manage and their progress. Delete your registration, personal access rules, sessions and usage records. Tests keep student reports with a generic title and no creator email. School-wide access rules remain.',
                    style: QuizTheme.body,
                  ),
                  if (_grant != null)
                    QuizButton(
                      label: _student == student
                          ? 'Selected'
                          : student
                          ? 'Choose student'
                          : 'Choose educator',
                      color: _student == student ? ink : null,
                      onPressed: _busy
                          ? null
                          : () => setState(() {
                              _student = student;
                              _confirmation.clear();
                            }),
                    ),
                ],
              ),
            ),
          if (_error != null)
            Semantics(
              liveRegion: true,
              child: Text(_error!, style: QuizTheme.body),
            ),
          if (_grant != null && _student != null) ...[
            const Text(
              'Type DELETE to confirm. This is immediate and cannot be undone.',
              style: QuizTheme.body,
            ),
            TextField(
              controller: _confirmation,
              enabled: !_busy,
              autocorrect: false,
              textCapitalization: TextCapitalization.characters,
              onChanged: (_) => setState(() {}),
              style: const TextStyle(color: ink),
              decoration: const InputDecoration(
                filled: true,
                fillColor: Colors.white,
                labelText: 'Confirmation',
                border: OutlineInputBorder(),
              ),
            ),
            QuizButton(
              label: _busy
                  ? 'Please wait…'
                  : _student!
                  ? 'Delete student profile'
                  : 'Delete educator profile',
              color: const Color(0xFFBE123C),
              onPressed: _busy || _confirmation.text != 'DELETE'
                  ? null
                  : () => _run(deleting: true),
            ),
          ],
          QuizButton(
            label: _grant == null ? 'Verify email' : 'Verify another account',
            color: ink,
            onPressed: _busy ? null : () => _run(),
          ),
          TextButton(
            onPressed: _busy ? null : () => Navigator.of(context).pop(),
            child: const Text('Cancel', style: QuizTheme.body),
          ),
        ],
      ],
    ),
  );
}
