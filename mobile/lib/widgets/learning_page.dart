import 'package:material_ui/material_ui.dart';

import '../core/quiz_theme.dart';
import 'quiz_page.dart';

class LearningPage extends StatelessWidget {
  const LearningPage({
    super.key,
    required this.title,
    required this.children,
    this.onBack,
    this.onRefresh,
    this.width = 672,
    this.trailing,
  });
  final String title;
  final List<Widget> children;
  final VoidCallback? onBack;
  final RefreshCallback? onRefresh;
  final double width;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => QuizPage(
    onRefresh: onRefresh,
    child: Column(
      children: [
        Container(
          color: QuizTheme.glass,
          child: SafeArea(
            bottom: false,
            child: Center(
              child: ConstrainedBox(
                constraints: BoxConstraints(maxWidth: width + 32),
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(4, 6, 16, 6),
                  child: Row(
                    children: [
                      BackButton(color: Colors.white, onPressed: onBack),
                      Expanded(
                        child: Semantics(
                          header: true,
                          child: Text(title, style: QuizTheme.heading),
                        ),
                      ),
                      ?trailing,
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 20),
            child: ConstrainedBox(
              constraints: BoxConstraints(maxWidth: width),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: 16,
                children: children,
              ),
            ),
          ),
        ),
      ],
    ),
  );
}
