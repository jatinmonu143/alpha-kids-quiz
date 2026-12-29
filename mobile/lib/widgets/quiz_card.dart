import 'package:material_ui/material_ui.dart';

import '../core/quiz_theme.dart';

/// The site uses a translucent white surface over a smooth gradient.
class QuizCard extends StatelessWidget {
  const QuizCard({
    super.key,
    required this.child,
    this.onTap,
    this.padding = const EdgeInsets.all(20),
  });

  final Widget child;
  final VoidCallback? onTap;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    final content = Padding(padding: padding, child: child);
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        boxShadow: const [
          BoxShadow(
            color: Color(0x190F082E),
            offset: Offset(0, 7),
            blurRadius: 12,
          ),
        ],
      ),
      child: Material(
        color: QuizTheme.glass,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: const BorderSide(color: QuizTheme.glass),
        ),
        clipBehavior: Clip.antiAlias,
        child: onTap == null ? content : InkWell(onTap: onTap, child: content),
      ),
    );
  }
}
