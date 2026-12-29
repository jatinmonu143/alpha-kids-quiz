import 'package:material_ui/material_ui.dart';

/// Matches the two glossy button treatments on the web home page.
class QuizButton extends StatelessWidget {
  const QuizButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.compact = false,
    this.color,
    this.semanticLabel,
  });

  final String label;
  final String? semanticLabel;
  final VoidCallback? onPressed;
  final Color? color;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(compact ? 8 : 40);
    final fill =
        color ?? (compact ? const Color(0xFFFFB900) : const Color(0xFF00BCFF));
    return Semantics(
      button: true,
      enabled: onPressed != null,
      label: semanticLabel ?? label,
      excludeSemantics: true,
      onTap: onPressed,
      child: Material(
        borderRadius: radius,
        color: onPressed == null ? const Color(0x559294AF) : fill,
        clipBehavior: Clip.antiAlias,
        child: Ink(
          decoration: BoxDecoration(
            borderRadius: radius,
            gradient: const LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [
                Color(0x84FFFFFF),
                Color(0x0AFFFFFF),
                Color(0x00FFFFFF),
                Color(0x26000000),
              ],
              stops: [0, .18, .84, 1],
            ),
          ),
          child: InkWell(
            onTap: onPressed,
            child: Stack(
              alignment: Alignment.center,
              children: [
                const Positioned(
                  top: 4,
                  left: 4,
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: RadialGradient(
                        colors: [Color(0x80FFFFFF), Color(0x00FFFFFF)],
                      ),
                    ),
                    child: SizedBox.square(dimension: 22),
                  ),
                ),
                Padding(
                  padding: EdgeInsets.symmetric(
                    horizontal: compact ? 16 : 24,
                    vertical: compact ? 12 : 16,
                  ),
                  child: Text(
                    label.toUpperCase(),
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: compact ? Colors.black : Colors.white,
                      fontSize: compact ? 12 : 18,
                      letterSpacing: compact ? .15 : .7,
                      fontWeight: compact ? FontWeight.w700 : FontWeight.w900,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
