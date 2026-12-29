import 'package:flutter_svg/flutter_svg.dart';
import 'package:material_ui/material_ui.dart';

import '../../widgets/player_fields.dart';
import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';

class StudentScreen extends StatefulWidget {
  const StudentScreen({super.key, required this.site, this.allowGuest = false});
  final bool allowGuest;
  final QuizSite site;

  static Future<bool> open(
    BuildContext context,
    QuizSite site, {
    bool allowGuest = false,
  }) async =>
      await Navigator.of(context).push<bool>(
        MaterialPageRoute(
          builder: (_) => StudentScreen(site: site, allowGuest: allowGuest),
        ),
      ) ??
      false;

  @override
  State<StudentScreen> createState() => _StudentScreenState();
}

class _StudentScreenState extends State<StudentScreen> {
  final _code = TextEditingController();
  final _pin = TextEditingController();
  @override
  void dispose() {
    _code.dispose();
    _pin.dispose();
    super.dispose();
  }

  bool _busy = false;
  String? _error;

  Future<void> _submit() async {
    if (_busy) return;
    if (_code.text.length != 10 || _pin.text.length != 6) {
      setState(
        () => _error = 'Enter your 10-digit profile code and 6-digit PIN.',
      );
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (!await widget.site.signIn(_code.text, _pin.text)) return;
      if (mounted) Navigator.of(context).pop(true);
    } on SiteError catch (e) {
      _error = e.message;
    } catch (_) {
      _error = 'Sign-in failed. Check your connection and try again.';
    } finally {
      if (mounted) {
        setState(() {
          _busy = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !_busy,
      child: LearningPage(
        title: 'Student Login',
        onBack: _busy ? () {} : null,
        width: 512,
        children: [
          const Text(
            'Ask a parent for your profile code and PIN to save your progress.',
            style: QuizTheme.body,
          ),
          QuizCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 16,
              children: [
                SvgPicture.asset('assets/icon/student.svg', height: 78),
                if (widget.allowGuest) ...[
                  QuizButton(
                    label: 'Play as guest',
                    onPressed: _busy
                        ? null
                        : () {
                            widget.site.playAsGuest();
                            Navigator.of(context).pop(true);
                          },
                  ),
                  const Text(
                    'Guest practice stays on this device. Stars and progress won’t be saved.',
                    style: QuizTheme.body,
                  ),
                ],
                QuizTextField(
                  controller: _code,
                  label: 'Profile code',
                  hint: '10 digits',
                  type: TextInputType.number,
                  maxLength: 10,
                ),
                QuizTextField(
                  controller: _pin,
                  label: 'PIN',
                  hint: '6 digits',
                  type: TextInputType.number,
                  maxLength: 6,
                  obscure: true,
                ),
                if (_error != null)
                  Semantics(
                    liveRegion: true,
                    child: Text(_error!, style: QuizTheme.body),
                  ),
                QuizButton(
                  label: _busy ? 'Please wait…' : 'Sign in',
                  onPressed: _busy ? null : _submit,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
