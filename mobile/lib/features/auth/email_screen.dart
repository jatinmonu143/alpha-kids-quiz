import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/player_fields.dart';
import '../../widgets/quiz_card.dart';
import '../../widgets/quiz_button.dart';

class EmailScreen extends StatefulWidget {
  const EmailScreen({super.key, required this.site, this.deleting = false});
  final QuizSite site;
  final bool deleting;
  @override
  State<EmailScreen> createState() => _EmailScreenState();
}

class _EmailScreenState extends State<EmailScreen> {
  final _email = TextEditingController();
  final _code = TextEditingController();
  bool _busy = false, _sent = false;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    _code.dispose();
    super.dispose();
  }

  Future<void> _next() async {
    if (_busy) return;
    final address = _email.text.trim();
    if (!_sent && !RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(address)) {
      setState(() => _error = 'Enter a valid email address.');
      return;
    }
    if (_sent && _code.text.length != 8) {
      setState(() => _error = 'Enter all eight digits.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (!_sent) {
        await widget.site.requestCode(address, deleting: widget.deleting);
        _sent = true;
      } else if (widget.deleting) {
        final grant = await widget.site.verifyForDeletion(address, _code.text);
        if (mounted) Navigator.pop(context, grant);
      } else {
        await widget.site.signInEducator(address, _code.text);
        if (mounted) Navigator.pop(context, true);
      }
    } on SiteError catch (e) {
      _error = e.message;
    } catch (_) {
      _error = 'Couldn’t verify your email. Please try again.';
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !_busy,
    child: LearningPage(
      width: 512,
      title: widget.deleting ? 'Verify for deletion' : 'Adult sign-in',
      onBack: _busy ? () {} : null,
      children: [
        QuizCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 14,
            children: [
              if (!_sent) ...[
                Text(
                  widget.deleting
                      ? 'Use the email of the account you want to remove.'
                      : 'Enter your approved teacher or parent email.',
                  style: QuizTheme.body,
                ),
                QuizTextField(
                  controller: _email,
                  label: 'Email',
                  hint: 'adult@example.com',
                  type: TextInputType.emailAddress,
                  maxLength: 254,
                ),
                const Text(
                  'We use our email provider to send you a one-time verification code. Never share your code.',
                  style: QuizTheme.body,
                ),
              ] else ...[
                Text(
                  'Check ${_email.text.trim()}. Your code expires in five minutes.',
                  style: QuizTheme.body,
                ),
                QuizTextField(
                  controller: _code,
                  label: 'Email code',
                  hint: '8 digits',
                  type: TextInputType.number,
                  maxLength: 8,
                  obscure: true,
                ),
                TextButton(
                  onPressed: _busy
                      ? null
                      : () => setState(() {
                          _sent = false;
                          _code.clear();
                          _error = null;
                        }),
                  child: const Text(
                    'Change email or request another code',
                    style: QuizTheme.body,
                  ),
                ),
              ],
              if (_error != null) Text(_error!, style: QuizTheme.body),
              QuizButton(
                label: _busy
                    ? 'Please wait…'
                    : _sent
                    ? 'Verify code'
                    : 'Send code',
                onPressed: _busy ? null : _next,
              ),
            ],
          ),
        ),
      ],
    ),
  );
}
