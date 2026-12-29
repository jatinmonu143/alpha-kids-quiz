import 'package:file_picker/file_picker.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';
import '../quiz/quiz_field.dart';
import 'certificate.dart';

class CertificateScreen extends StatefulWidget {
  const CertificateScreen({
    super.key,
    required this.certificate,
    this.fromDashboard = false,
  });

  final Certificate certificate;
  final bool fromDashboard;

  static Future<bool?> open(
    BuildContext context,
    Certificate certificate, {
    bool fromDashboard = false,
  }) => Navigator.of(context).push<bool>(
    MaterialPageRoute(
      builder: (_) => CertificateScreen(
        certificate: certificate,
        fromDashboard: fromDashboard,
      ),
    ),
  );

  @override
  State<CertificateScreen> createState() => _CertificateScreenState();
}

class _CertificateScreenState extends State<CertificateScreen> {
  bool _saving = false;
  String? _message;

  Future<void> _download() async {
    if (_saving) return;
    setState(() {
      _saving = true;
      _message = null;
    });
    try {
      final certificate = widget.certificate;
      final bytes = await certificate.generate();
      if (!mounted) return;
      final uri = await FilePicker.saveFile(
        fileName: certificate.filename,
        bytes: bytes,
        mimeType: 'application/pdf',
      );
      if (uri != null) _message = 'Your certificate was saved.';
    } catch (_) {
      _message = 'Could not save the PDF. Please try again.';
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final cert = widget.certificate;
    return LearningPage(
      title: 'Your Certificate',
      children: [
        const Text(
          'Download your Certificate of Achievement as a PDF.',
          style: QuizTheme.body,
        ),
        QuizCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 16,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 18,
                  vertical: 26,
                ),
                decoration: BoxDecoration(
                  color: Colors.white70,
                  borderRadius: BorderRadius.circular(24),
                ),
                child: Column(
                  spacing: 12,
                  children: [
                    const Icon(Icons.school_rounded, color: ink, size: 56),
                    Text(
                      'Certificate of Achievement',
                      style: QuizTheme.heading.copyWith(
                        color: ink,
                        fontSize: 24,
                      ),
                      textAlign: TextAlign.center,
                    ),
                    for (final (label, value) in [
                      ('Student', cert.name),
                      ('Subject', cert.subject),
                      ('Score', '${cert.percent}%'),
                      ('Date', cert.date),
                    ])
                      Text.rich(
                        TextSpan(
                          text: '$label: ',
                          children: [
                            TextSpan(
                              text: value,
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ],
                        ),
                        style: const TextStyle(color: ink, fontSize: 16),
                        textAlign: TextAlign.center,
                      ),
                  ],
                ),
              ),
              if (_message != null)
                Semantics(
                  liveRegion: true,
                  child: Text(_message!, style: QuizTheme.body),
                ),
              QuizButton(
                label: _saving ? 'Saving…' : 'Download Certificate PDF',
                color: const Color(0xFFF59E0B),
                onPressed: _saving ? null : _download,
              ),
              QuizButton(
                label: widget.fromDashboard
                    ? 'Back to Dashboard'
                    : 'Back to Quiz',
                onPressed: _saving ? null : () => Navigator.pop(context, true),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
