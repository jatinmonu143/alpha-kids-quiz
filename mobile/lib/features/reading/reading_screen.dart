import '../auth/adult_gate.dart';
import '../../widgets/content_report.dart';

import 'package:flutter_svg/flutter_svg.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/player_fields.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';
import '../quiz/quiz_field.dart';
import '../quiz/quiz_models.dart';
import '../quiz/quiz_play.dart';
import 'story_video.dart';

class ReadingScreen extends StatefulWidget {
  const ReadingScreen({super.key, required this.site, required this.openPage});
  final QuizSite site;
  final Future<bool> Function(Uri) openPage;

  @override
  State<ReadingScreen> createState() => _ReadingScreenState();
}

typedef _Listing = ({String id, String title, int age, bool video});

class _ReadingScreenState extends State<ReadingScreen> {
  late final _student = widget.site.student!;
  late int _grade = widget.site.settings.grade;
  late Future<List<_Listing>> _stories = _list();
  bool _busy = false;
  String? _error;

  Future<List<_Listing>> _list() async {
    final data = await widget.site.api(
      '/api/comprehension/list',
      query: {'grade': '$_grade', 'take': '20'},
    );
    return [
      for (final row in data['passages'] as List)
        (
          id: row['id'] as String,
          title: row['title'] as String,
          age: row['age'] as int,
          video:
              storyVideosEnabled &&
              videoEmbed(row['youtubeVideoId']?.trim()) != null,
        ),
    ];
  }

  void _refresh(int grade) => setState(() {
    _grade = grade;
    _error = null;
    _stories = _list();
  });

  Future<void> _read([String? id]) async {
    if (_busy) return;
    FocusScope.of(context).unfocus();
    final player = _student.name;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final data = await widget.site.api(
        '/api/comprehension/passage',
        query: {'grade': '$_grade', 'id': ?id},
      );
      final row = data['passage'] as Map<String, dynamic>;
      final questions = (data['questions'] as List)
          .map((q) => Question.fromJson(q))
          .toList();
      if (row['grade'] != _grade ||
          (id != null && row['id'] != id) ||
          questions.isEmpty ||
          (row['passage'] as String).trim().isEmpty) {
        throw const SiteError(
          'This story isn’t ready yet. Pick another story.',
        );
      }
      final round = QuizRound(
        questions: questions,
        subject: 'Reading',
        grade: _grade,
        studentId: _student.id,
        name: player,
        goal: questions.length,
        story: (id: row['id'] as String, title: row['title'] as String),
      );
      if (!mounted) return;
      final start = await Navigator.of(context).push<bool>(
        MaterialPageRoute(
          builder: (_) =>
              _Passage(site: widget.site, row: row, openPage: widget.openPage),
        ),
      );
      if (!mounted || start != true) return;
      await Navigator.of(context).push<void>(
        MaterialPageRoute(
          builder: (_) => RoundScreen(
            round: round,
            site: widget.site,
            passage: (_) => _Passage(
              site: widget.site,
              row: row,
              openPage: widget.openPage,
              reviewing: true,
            ),
          ),
        ),
      );
      if (mounted && widget.site.student?.id != _student.id) {
        Navigator.pop(context);
      }
    } on SiteError catch (e) {
      _error = e.message;
    } catch (_) {
      _error = 'Could not load this story. Try again or choose another.';
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => LearningPage(
    title: 'Comprehension Quiz',
    trailing: SvgPicture.asset('assets/icon/reading.svg', height: 38),
    children: [
      const Text(
        'Read a short passage and answer questions.',
        style: QuizTheme.body,
      ),
      QuizCard(
        child: AbsorbPointer(
          absorbing: _busy,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 12,
            children: [
              Text(_student.name, style: QuizTheme.heading),
              NumberStepper(
                label: 'Grade',
                value: _grade,
                max: 12,
                change: _refresh,
              ),
              if (_error != null)
                Semantics(
                  liveRegion: true,
                  child: Text(_error!, style: fieldLabel),
                ),
              QuizButton(
                label: _busy ? 'Loading…' : 'Start Random',
                color: ink,
                onPressed: _busy ? null : _read,
              ),
            ],
          ),
        ),
      ),
      Row(
        children: [
          const Expanded(
            child: Text('Passage Stories', style: QuizTheme.heading),
          ),
          IconButton(
            tooltip: 'Refresh Stories',
            onPressed: _busy ? null : () => _refresh(_grade),
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      FutureBuilder(
        future: _stories,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            return QuizCard(
              child: Column(
                spacing: 12,
                children: [
                  const Text(
                    'Could not load the stories.',
                    style: QuizTheme.body,
                  ),
                  QuizButton(
                    label: 'Refresh Stories',
                    onPressed: () => _refresh(_grade),
                  ),
                ],
              ),
            );
          }
          final stories = snapshot.requireData;
          if (stories.isEmpty) {
            return QuizCard(
              child: Text(
                'No stories for Grade $_grade yet. Try another grade.',
                style: QuizTheme.body,
              ),
            );
          }
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 12,
            children: [
              for (final story in stories)
                QuizCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    spacing: 10,
                    children: [
                      Text(
                        'Reading · Grade $_grade · Age ${story.age}${story.video ? ' · Video' : ''}',
                        style: QuizTheme.body,
                      ),
                      Text(story.title, style: QuizTheme.heading),
                      QuizButton(
                        label: 'Start This Story',
                        compact: true,
                        onPressed: _busy ? null : () => _read(story.id),
                      ),
                    ],
                  ),
                ),
            ],
          );
        },
      ),
    ],
  );
}

class _Passage extends StatefulWidget {
  final QuizSite site;
  const _Passage({
    required this.site,
    required this.row,
    required this.openPage,
    this.reviewing = false,
  });
  final Map<String, dynamic> row;
  final Future<bool> Function(Uri) openPage;
  final bool reviewing;
  @override
  State<_Passage> createState() => _PassageState();
}

class _PassageState extends State<_Passage> {
  bool _video = false;

  Widget _tab(bool video, String label) => Expanded(
    child: Semantics(
      selected: video == _video,
      child: FilledButton(
        style: FilledButton.styleFrom(
          backgroundColor: video == _video ? ink : Colors.white70,
          foregroundColor: video == _video ? Colors.white : ink,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(10),
          ),
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 14),
        ),
        onPressed: () async {
          if (video &&
              !_video &&
              !await adultGate(
                context,
                'Allow this YouTube video? YouTube receives device and playback data.',
              )) {
            return;
          }
          if (mounted) setState(() => _video = video);
        },
        child: Text(
          label,
          textAlign: TextAlign.center,
          style: const TextStyle(fontWeight: FontWeight.w800),
        ),
      ),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final row = widget.row;
    final embed = storyVideosEnabled
        ? videoEmbed(row['youtubeVideoId']?.trim())
        : null;
    return LearningPage(
      title: 'Read The Passage',
      children: [
        Text(
          '${row['title']} · Reading · Grade ${row['grade']}',
          style: QuizTheme.body,
        ),
        ContentReport(site: widget.site, id: row['id'], passage: true),
        if (embed != null)
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 8,
              children: [
                _tab(false, 'Read In Text'),
                _tab(true, 'Watch Story'),
              ],
            ),
          ),
        if (_video && embed != null)
          QuizCard(
            padding: const EdgeInsets.all(10),
            child: StoryVideo(
              embed: embed,
              openPage: widget.openPage,
              credit: row['youtubeCredit'],
              creditUrl: row['youtubeCreditUrl'],
            ),
          )
        else
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: const Color(0xEEFFFFFF),
              borderRadius: BorderRadius.circular(14),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 12,
              children: [
                Text(
                  row['title'],
                  style: QuizTheme.heading.copyWith(color: ink),
                ),
                Text(
                  row['passage'],
                  style: const TextStyle(
                    color: ink,
                    fontSize: 17,
                    height: 1.65,
                  ),
                ),
              ],
            ),
          ),
        QuizButton(
          label: widget.reviewing ? 'Resume Quiz' : 'Answer Questions',
          color: ink,
          onPressed: () => Navigator.pop(context, true),
        ),
        if (!widget.reviewing)
          QuizButton(
            label: 'Change Options',
            onPressed: () => Navigator.pop(context, false),
          ),
      ],
    );
  }
}
