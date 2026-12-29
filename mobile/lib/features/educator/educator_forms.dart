import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/quiz_form.dart';
import '../../widgets/player_fields.dart';
import '../quiz/quiz_models.dart';

class RegistrationScreen extends StatefulWidget {
  const RegistrationScreen({super.key, required this.site});
  final QuizSite site;
  @override
  State<RegistrationScreen> createState() => _RegistrationScreenState();
}

class _RegistrationScreenState extends State<RegistrationScreen> {
  final _name = TextEditingController();
  final _mobile = TextEditingController();
  final _email = TextEditingController();
  String _role = 'Teacher';
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _mobile.dispose();
    _email.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    if (_busy) return;
    FocusScope.of(context).unfocus();
    final email = _email.text.trim();
    final mobile = _mobile.text.trim();
    if (_name.text.trim().isEmpty ||
        mobile.replaceAll(RegExp(r'\D'), '').length < 6 ||
        !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(email)) {
      setState(
        () => _error = 'Enter your full name, mobile number and email address.',
      );
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final data = await widget.site.api(
        '/api/educator/register',
        data: {
          'fullName': _name.text.trim(),
          'mobile': mobile,
          'email': email,
          'role': _role.toLowerCase(),
        },
      );
      if (data['ok'] != true) throw const FormatException();
      if (mounted) Navigator.pop(context, true);
    } on SiteError catch (e) {
      _error = e.message;
    } catch (_) {
      _error = 'Couldn’t send your request. Please retry.';
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => QuizFormPage(
    title: 'Teacher/Parent Registration',
    description: 'Request access using your adult email address.',
    busy: _busy,
    error: _error,
    submit: _send,
    action: 'Submit Request',
    children: [
      QuizSelect('Role', _role, const [
        'Teacher',
        'Parent',
      ], (v) => setState(() => _role = v)),
      QuizTextField(
        controller: _name,
        label: 'Full Name',
        hint: 'Jane Doe',
        maxLength: 100,
      ),
      QuizTextField(
        controller: _mobile,
        label: 'Mobile Number',
        hint: 'Mobile number',
        type: TextInputType.phone,
        maxLength: 25,
      ),
      QuizTextField(
        controller: _email,
        label: 'Email',
        hint: 'teacher@school.com',
        type: TextInputType.emailAddress,
        maxLength: 254,
      ),
    ],
  );
}

typedef CreatedTest = ({String id, String code, bool fallback});

class CreateTestScreen extends StatefulWidget {
  const CreateTestScreen({
    super.key,
    required this.site,
    required this.ai,
    this.remaining,
    this.admin = false,
  });
  final QuizSite site;
  final bool ai, admin;
  final int? remaining;
  @override
  State<CreateTestScreen> createState() => _CreateTestScreenState();
}

enum _Source {
  bank('Use question bank only'),
  missing('Fill missing with AI'),
  all('Generate all questions with AI');

  const _Source(this.label);
  final String label;
}

class _CreateTestScreenState extends State<CreateTestScreen> {
  final _title = TextEditingController(text: 'Term Test');
  String _term = '1st Term', _subject = 'Math', _difficulty = 'Mixed';
  int _age = 9, _grade = 4, _count = 10;
  late _Source _mode = widget.ai ? _Source.all : _Source.missing;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _title.dispose();
    super.dispose();
  }

  Future<void> _create() async {
    if (_busy) return;
    FocusScope.of(context).unfocus();
    if (_title.text.trim().isEmpty) {
      setState(() => _error = 'Enter a test title.');
      return;
    }
    setState(() {
      _error = null;
      _busy = true;
    });
    try {
      final data = await widget.site.api(
        widget.admin ? '/api/admin/tests' : '/api/educator/tests',
        data: {
          'title': _title.text.trim(),
          'term': _term,
          'subject': _subject,
          'difficulty': _difficulty,
          'grade': _grade,
          'age': _age,
          'count': _count,
          'autoGenerate': _mode != _Source.bank,
          'forceGenerate': _mode == _Source.all,
        },
      );
      if (data['ok'] != true ||
          !RegExp(r'^\d{8}$').hasMatch(data['accessCode'] ?? '')) {
        throw const FormatException();
      }
      if (mounted) {
        Navigator.pop<CreatedTest>(context, (
          id: data['id'] as String,
          code: data['accessCode'] as String,
          fallback: data['fallbackUsed'] == true,
        ));
      }
    } on SiteError catch (e) {
      if (e.status == 401 && widget.admin && mounted) {
        Navigator.popUntil(
          context,
          (route) => route.settings.name == '/admin' || route.isFirst,
        );
      }
      _error = e.message;
    } on TimeoutException {
      _error = 'The server is taking a while. Check Tests before creating another test.';
    } catch (_) {
      _error = 'Couldn’t confirm creation. Check Tests before retrying.';
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => QuizFormPage(
    title: widget.admin ? 'Create AI Test' : 'Create Test',
    description: 'Term-based tests with an 8-digit code.',
    busy: _busy,
    error: _error,
    submit: _create,
    action: switch (_mode) {
      _Source.bank => 'Create Test',
      _Source.missing => 'Create Test (Fill Missing)',
      _Source.all => 'Generate & Create Test',
    },
    children: [
      QuizSelect('Term', _term, const [
        '1st Term',
        '2nd Term',
        '3rd Term',
        'Final Term',
      ], (v) => setState(() => _term = v)),
      QuizTextField(
        controller: _title,
        label: 'Test Title',
        hint: 'Term Test',
        maxLength: 80,
        type: TextInputType.text,
      ),
      QuizSelect(
        'Subject',
        _subject,
        subjects.keys,
        (v) => setState(() => _subject = v),
      ),
      LayoutBuilder(
        builder: (context, constraints) {
          final age = NumberStepper(
            label: 'Age',
            value: _age,
            min: 5,
            max: 18,
            change: (v) => setState(() => _age = v),
          );
          final grade = NumberStepper(
            label: 'Grade',
            value: _grade,
            max: 12,
            change: (v) => setState(() => _grade = v),
          );
          return constraints.maxWidth >=
                  MediaQuery.textScalerOf(context).scale(295)
              ? Row(
                  spacing: 12,
                  children: [
                    Expanded(child: age),
                    Expanded(child: grade),
                  ],
                )
              : Column(spacing: 14, children: [age, grade]);
        },
      ),
      QuizSelect('Difficulty', _difficulty, const [
        'Mixed',
        'Easy',
        'Medium',
        'Hard',
      ], (v) => setState(() => _difficulty = v)),
      NumberStepper(
        label: 'Questions',
        value: _count,
        min: 5,
        max: 100,
        change: (v) => setState(() => _count = v),
      ),
      const Text('Question Source', style: fieldLabel),
      if (widget.ai)
        Text(_mode.label, style: QuizTheme.heading)
      else
        RadioGroup<_Source>(
          groupValue: _mode,
          onChanged: (v) {
            if (v != null) setState(() => _mode = v);
          },
          child: Column(
            children: [
              for (final mode in _Source.values)
                RadioListTile<_Source>(
                  value: mode,
                  contentPadding: EdgeInsets.zero,
                  activeColor: Colors.amberAccent,
                  title: Text(
                    mode.label,
                    style: QuizTheme.body.copyWith(fontWeight: FontWeight.w700),
                  ),
                ),
            ],
          ),
        ),
      if (_mode != _Source.bank)
        Text(
          '${widget.remaining == null ? '' : '${widget.remaining} AI questions left today. '}The server can use fallback questions when AI is unavailable.',
          style: QuizTheme.body,
        ),
    ],
  );
}
