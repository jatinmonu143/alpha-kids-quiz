import 'package:flutter_svg/flutter_svg.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/quiz_theme.dart';

const _menu = {
  'Play Quiz': '/quiz',
  'Comprehension': '/comprehension',
  'Daily Challenge': '/daily-challenge',
  'Tests': '/test',
  'Question Bank': '/questions',
  'Leaderboard': '/leaderboard',
  'Admin': '/admin',
};

class HomeHeader extends StatefulWidget {
  const HomeHeader({
    super.key,
    required this.student,
    required this.educator,
    required this.navigate,
  });

  final String student;
  final String educator;
  final ValueChanged<String> navigate;

  @override
  State<HomeHeader> createState() => _HomeHeaderState();
}

class _HomeHeaderState extends State<HomeHeader> {
  bool expanded = false;

  void _open(String path) {
    if (expanded) setState(() => expanded = false);
    widget.navigate(path);
  }

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: const BoxDecoration(
        color: QuizTheme.glass,
        border: Border(bottom: BorderSide(color: Colors.white24)),
      ),
      child: SafeArea(
        bottom: false,
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 1152),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              child: LayoutBuilder(
                builder: (context, size) {
                  final inline =
                      size.maxWidth >= 1040 &&
                      MediaQuery.textScalerOf(context).scale(14) <= 15;
                  return Column(
                    children: [
                      Row(
                        children: [
                          if (!inline) ...[
                            Semantics(
                              expanded: expanded,
                              child: IconButton(
                                tooltip: 'Toggle menu',
                                style: IconButton.styleFrom(
                                  backgroundColor: Colors.white10,
                                  foregroundColor: Colors.white,
                                  side: const BorderSide(color: Colors.white24),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                ),
                                onPressed: () =>
                                    setState(() => expanded = !expanded),
                                icon: Icon(expanded ? Icons.close : Icons.menu),
                              ),
                            ),
                            const SizedBox(width: 8),
                          ],
                          const Expanded(
                            child: Align(
                              alignment: Alignment.centerLeft,
                              child: FittedBox(
                                fit: BoxFit.scaleDown,
                                child: Text(
                                  'AlphaKidsQuiz',
                                  style: TextStyle(
                                    fontSize: 18,
                                    fontWeight: FontWeight.w800,
                                    letterSpacing: -.45,
                                    color: Colors.white,
                                  ),
                                ),
                              ),
                            ),
                          ),
                          if (inline)
                            Expanded(
                              flex: 5,
                              child: Wrap(
                                alignment: WrapAlignment.center,
                                children: [
                                  for (final link in _menu.entries)
                                    TextButton(
                                      style: TextButton.styleFrom(
                                        foregroundColor: Colors.white,
                                      ),
                                      onPressed: () => _open(link.value),
                                      child: Text(link.key),
                                    ),
                                ],
                              ),
                            ),
                          const SizedBox(width: 8),
                          _Profile(
                            icon: 'student',
                            label: widget.student,
                            onTap: () => _open('/dashboard'),
                          ),
                          const SizedBox(width: 6),
                          _Profile(
                            icon: 'teacher',
                            label: widget.educator,
                            onTap: () => _open('/educator'),
                          ),
                        ],
                      ),
                      if (!inline && expanded)
                        for (final link in _menu.entries)
                          Padding(
                            padding: const EdgeInsets.only(top: 8),
                            child: TextButton(
                              style: TextButton.styleFrom(
                                alignment: Alignment.centerLeft,
                                foregroundColor: Colors.white,
                                backgroundColor: Colors.white10,
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                minimumSize: const Size.fromHeight(48),
                              ),
                              onPressed: () => _open(link.value),
                              child: Text(link.key),
                            ),
                          ),
                    ],
                  );
                },
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Profile extends StatelessWidget {
  const _Profile({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final String icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    child: InkWell(
      borderRadius: BorderRadius.circular(8),
      onTap: onTap,
      child: SizedBox(
        width: 52,
        child: Column(
          children: [
            SvgPicture.asset('assets/icon/$icon.svg', width: 36, height: 36),
            const SizedBox(height: 3),
            Text(
              label.toUpperCase(),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                color: Colors.white,
                fontWeight: FontWeight.w600,
                fontSize: 8,
              ),
            ),
          ],
        ),
      ),
    ),
  );
}
