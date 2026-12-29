import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../core/quiz_theme.dart';

/// Fill a short viewport and let the gradient extend with longer pages.
class QuizPage extends StatelessWidget {
  const QuizPage({super.key, required this.child, this.onRefresh});

  final Widget child;
  final RefreshCallback? onRefresh;

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
    value: SystemUiOverlayStyle.light,
    child: Scaffold(
      body: LayoutBuilder(
        builder: (context, viewport) {
          final content = SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            child: Container(
              constraints: BoxConstraints(minHeight: viewport.maxHeight),
              decoration: const BoxDecoration(gradient: QuizTheme.background),
              child: Material(type: MaterialType.transparency, child: child),
            ),
          );
          return onRefresh == null
              ? content
              : RefreshIndicator(onRefresh: onRefresh!, child: content);
        },
      ),
    ),
  );
}
