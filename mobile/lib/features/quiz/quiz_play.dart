import '../../widgets/content_report.dart';

import 'dart:async';
import 'dart:math' as math;

import 'package:clock/clock.dart';
import 'package:confetti/confetti.dart';
import 'package:flutter/services.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';
import 'quiz_field.dart';
import 'quiz_models.dart';
import 'quiz_results.dart';

class RoundScreen extends StatefulWidget {
  const RoundScreen({
    super.key,
    required this.round,
    required this.site,
    this.passage,
  });
  final QuizRound round;
  final QuizSite site;
  final WidgetBuilder? passage;

  @override
  State<RoundScreen> createState() => _RoundScreenState();
}

class _RoundScreenState extends State<RoundScreen> {
  late QuizRound _round = widget.round;
  bool _finished = false;

  @override
  Widget build(BuildContext context) => _finished
      ? QuizResults(
          round: _round,
          site: widget.site,

          retry: () => setState(() {
            _round = _round.retry();
            _finished = false;
          }),
        )
      : _Play(
          site: widget.site,
          round: _round,
          seconds: _round.daily != null ? 20 : widget.site.settings.seconds,
          passage: widget.passage,
          finish: () => setState(() {
            _finished = true;
          }),
        );
}

class _Play extends StatefulWidget {
  final QuizSite site;
  const _Play({
    required this.site,
    required this.round,
    required this.seconds,
    required this.finish,
    required this.passage,
  });
  final QuizRound round;
  final int seconds;
  final VoidCallback finish;
  final WidgetBuilder? passage;

  @override
  State<_Play> createState() => _PlayState();
}

class _PlayState extends State<_Play> {
  final _confetti = ConfettiController(
    duration: const Duration(milliseconds: 300),
  );
  late final AppLifecycleListener _lifecycle;
  Timer? _timer;
  late DateTime _deadline;
  late int _left;
  int _index = 0;
  bool _paused = false;
  bool _reading = false;
  Choice? _feedback;
  QuizRound get _round => widget.round;
  Question get _current => _round.questions[_index];

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(onPause: _pause, onResume: _resume);
    _begin();
  }

  void _begin() {
    _feedback = null;
    _left = widget.seconds;
    _deadline = clock.now().add(Duration(seconds: _left));
    _tick();
  }

  // Keep the original deadline across interruptions. Only the question that
  // was visible can time out while the app is in the background.
  void _pause() {
    _paused = true;
    _timer?.cancel();
  }

  void _resume() {
    if (!_paused) return;
    _paused = false;
    if (_reading) return;
    if (_feedback != null) {
      _advanceSoon();
    } else {
      _tick();
    }
  }

  Future<void> _backToPassage() async {
    final builder = widget.passage;
    if (builder == null || _reading || _paused || _feedback != null) return;
    if (!clock.now().isBefore(_deadline)) {
      _answer(null);
      return;
    }
    _reading = true;
    _timer?.cancel();
    await Navigator.of(context).push<bool>(MaterialPageRoute(builder: builder));
    if (!mounted) return;
    _reading = false;
    // As on the web, rereading restarts only this question's timer.
    // Keep the same round, previous answers, score and attempt ID.
    setState(_begin);
  }

  void _tick() {
    if (_reading || _paused) return;
    final remaining = _deadline.difference(clock.now()).inMilliseconds;
    if (remaining <= 0) {
      _answer(null);
      return;
    }
    final seconds = math.min(_left, (remaining / 1000).ceil());
    if (seconds != _left) setState(() => _left = seconds);
    final delay = (remaining - (seconds - 1) * 1000).clamp(1, 1000);
    _timer = Timer(Duration(milliseconds: delay), () {
      if (!mounted || _paused) return;
      _tick();
    });
  }

  void _answer(String? option) {
    if (_feedback != null || _paused || _reading) return;
    _timer?.cancel();
    if (!clock.now().isBefore(_deadline)) option = null;
    final answer = (question: _current, selected: option);
    setState(() {
      _feedback = answer;
      _round.answers.add(answer);
      if (option == null) _left = 0;
    });
    if (answer.correct) {
      if (!MediaQuery.disableAnimationsOf(context)) _confetti.play();
      HapticFeedback.lightImpact();
    } else {
      HapticFeedback.selectionClick();
    }
    _advanceSoon();
  }

  void _advanceSoon() {
    _timer = Timer(const Duration(milliseconds: 900), _next);
  }

  void _next() {
    if (!mounted || _feedback == null || _paused) return;
    _timer?.cancel();
    if (_index + 1 == _round.questions.length) {
      widget.finish();
    } else {
      setState(() {
        _index++;
        _begin();
      });
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _lifecycle.dispose();
    _confetti.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final round = _round;
    final total = round.questions.length;
    final feedback = _feedback;
    final score = round.score;
    final wide =
        MediaQuery.sizeOf(context).width >= 768 &&
        MediaQuery.textScalerOf(context).scale(16) < 22;
    return Stack(
      children: [
        LearningPage(
          key: ValueKey(_index),
          title: round.exam?.title ?? round.story?.title ?? round.subject,
          width: 768,
          trailing: round.exam != null
              ? const Icon(Icons.assignment_rounded, size: 36)
              : round.daily != null
              ? const Icon(
                  Icons.track_changes_rounded,
                  color: Colors.amberAccent,
                  size: 38,
                )
              : SvgPicture.asset(
                  'assets/icon/${round.story != null ? 'reading' : subjects[round.subject]}.svg',
                  height: 38,
                ),
          children: [
            if (round.exam != null)
              Text(
                '${round.exam!.term} · ${round.subject} · Grade ${round.grade}',
                style: QuizTheme.body,
              ),
            Text(
              'Question ${_index + 1}/$total${round.practice ? '  ·  Practice' : ''}',
              style: QuizTheme.heading,
            ),
            Wrap(
              spacing: 8,
              runSpacing: 6,
              children: [
                if (round.exam != null)
                  _pill(Icons.lock_outline, 'Graded at the end')
                else
                  _pill(
                    Icons.star_rounded,
                    '${score * 10}',
                    color: Colors.amberAccent,
                  ),
                if (round.standard)
                  _pill(Icons.track_changes, 'Goal ${round.goal}'),
                _pill(Icons.timer_outlined, '${_left}s'),
              ],
            ),
            _progress(
              'Question Progress',
              (_index + 1) / total,
              const Color(0xFF00A63E),
            ),
            _progress(
              'Time Left',
              _left / widget.seconds,
              const Color(0xFFE7000B),
            ),
            if (round.standard)
              _progress(
                'Goal $score/${round.goal}',
                math.min(1, score / round.goal),
                score >= round.goal
                    ? const Color(0xFF00A63E)
                    : const Color(0xFFFFB900),
              ),
            QuizCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: 16,
                children: [
                  QuizField(
                    _current.prompt,
                    size: wide ? 22 : 18,
                    weight: FontWeight.w800,
                  ),
                  if (feedback != null)
                    if (round.exam == null)
                      _message(feedback)
                    else
                      Text(
                        feedback.selected == null
                            ? 'Time’s up!'
                            : 'Answer recorded',
                        style: QuizTheme.body,
                      ),
                  for (final row
                      in wide
                          ? const [
                              ['A', 'B'],
                              ['C', 'D'],
                            ]
                          : const [
                              ['A'],
                              ['B'],
                              ['C'],
                              ['D'],
                            ])
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      spacing: 12,
                      children: [
                        for (final key in row) Expanded(child: _option(key)),
                      ],
                    ),
                ],
              ),
            ),
            if (widget.passage != null)
              QuizButton(
                label: 'Back to Passage',
                color: ink,
                onPressed: feedback == null ? _backToPassage : null,
              ),
            ContentReport(
              site: widget.site,
              id: round.story?.id ?? _current.id,
              passage: round.story != null,
            ),
            Row(
              spacing: 16,
              children: [
                Expanded(
                  child: QuizButton(
                    label: 'Exit',
                    color: const Color(0xFFFF3949),
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                ),
                Expanded(
                  child: QuizButton(
                    label: 'Next',
                    onPressed: feedback == null ? null : _next,
                  ),
                ),
              ],
            ),
          ],
        ),
        Positioned.fill(
          child: IgnorePointer(
            child: Align(
              alignment: const Alignment(0, .36),
              child: ConfettiWidget(
                confettiController: _confetti,
                blastDirection: -math.pi / 2,
                blastDirectionality: BlastDirectionality.explosive,
                emissionFrequency: .1,
                numberOfParticles: 20,
                maxBlastForce: 25,
                minBlastForce: 12,
                colors: const [
                  Colors.amber,
                  Colors.cyanAccent,
                  Colors.white,
                  Colors.pinkAccent,
                  Colors.greenAccent,
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _pill(IconData icon, String text, {Color color = Colors.white}) =>
      Container(
        padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 8),
        decoration: BoxDecoration(
          color: QuizTheme.glass,
          borderRadius: BorderRadius.circular(28),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          spacing: 4,
          children: [
            Icon(icon, color: color, size: 19),
            Text(
              text,
              style: const TextStyle(
                color: Colors.white,
                fontWeight: FontWeight.w800,
              ),
            ),
          ],
        ),
      );

  Widget _progress(String label, double value, Color color) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: 4,
    children: [
      Text(
        label,
        style: QuizTheme.body.copyWith(
          fontSize: 12,
          fontWeight: FontWeight.w600,
        ),
      ),
      LinearProgressIndicator(
        value: value,
        minHeight: 11,
        color: color,
        backgroundColor: Colors.white54,
        borderRadius: BorderRadius.circular(12),
        semanticsLabel: label,
        stopIndicatorColor: Colors.transparent,
        trackGap: 0,
      ),
    ],
  );

  Widget _option(String key) {
    final selected = _feedback?.selected == key;
    final exam = _round.exam != null;
    final correct = !exam && _feedback != null && key == _current.correct;
    final field = _current.options[key]!;
    final color = correct
        ? const Color(0xFFD0FAE5)
        : selected
        ? (exam ? const Color(0xFFE0E7FF) : const Color(0xFFFFE4E6))
        : Colors.white70;
    final border = correct
        ? Colors.green
        : selected
        ? (exam ? Colors.indigo : Colors.red)
        : Colors.white60;
    return Semantics(
      button: true,
      selected: selected,
      enabled: _feedback == null,
      label: 'Option $key: ${field.text}',
      excludeSemantics: true,
      onTap: _feedback == null ? () => _answer(key) : null,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Material(
            color: color,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(10),
              side: BorderSide(color: border),
            ),
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: _feedback == null ? () => _answer(key) : null,
              child: Container(
                width: double.infinity,
                padding: const EdgeInsets.fromLTRB(16, 19, 16, 13),
                child: QuizField(field),
              ),
            ),
          ),
          Positioned(
            top: -7,
            left: 2,
            child: IgnorePointer(
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 2),
                decoration: BoxDecoration(
                  color: ink,
                  borderRadius: BorderRadius.circular(18),
                ),
                child: Text(
                  'OPTION $key',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 9,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _message(Choice answer) => Semantics(
    liveRegion: true,
    child: Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        color: answer.correct
            ? const Color(0xFFECFDF5)
            : const Color(0xFFFFF1F2),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: 6,
        children: [
          Text(
            answer.correct
                ? 'Correct!'
                : answer.selected == null
                ? 'Time’s up!'
                : 'Not quite!',
            style: TextStyle(
              fontWeight: FontWeight.w900,
              color: answer.correct
                  ? Colors.green.shade900
                  : Colors.red.shade900,
            ),
          ),
          if (answer.correct)
            const Text('Nice work, keep going!', style: TextStyle(color: ink))
          else
            AnswerLine('Correct answer:', _current, _current.correct),
          if (_current.explanation.text.isNotEmpty)
            QuizField(_current.explanation, size: 14),
        ],
      ),
    ),
  );
}
