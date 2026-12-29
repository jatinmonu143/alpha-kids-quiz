import 'dart:async';

import 'package:clock/clock.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/quiz_theme.dart';

// Next.js keys a challenge by the UTC date returned by /today.
DateTime dailyReset(String date) =>
    DateTime.parse('${date}T00:00:00Z').add(const Duration(days: 1));

class DailyCountdown extends StatefulWidget {
  const DailyCountdown({super.key, required this.date});
  final String date;

  @override
  State<DailyCountdown> createState() => _DailyCountdownState();
}

class _DailyCountdownState extends State<DailyCountdown> {
  late final Timer _timer;
  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 1), (_) => setState(() {}));
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final left = dailyReset(widget.date).difference(clock.now());
    String pair(int n) => n.toString().padLeft(2, '0');
    final time =
        '${pair(left.inHours)}:${pair(left.inMinutes % 60)}:${pair(left.inSeconds % 60)}';
    return Text(
      left.isNegative
          ? 'Refresh for today’s challenge'
          : 'Next challenge in $time',
      style: QuizTheme.body.copyWith(
        fontWeight: FontWeight.w700,
        fontFeatures: const [FontFeature.tabularFigures()],
      ),
    );
  }
}
