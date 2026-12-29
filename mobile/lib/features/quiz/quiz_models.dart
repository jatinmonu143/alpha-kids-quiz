import 'dart:math' as math;

const subjects = {
  'Math': 'math',
  'Science': 'science',
  'Social Science': 'social-science',
  'Grammar': 'grammar',
};

typedef Field = ({String text, String mode});
typedef Choice = ({Question question, String? selected});

extension Answer on Choice {
  bool get correct => question.correct == selected;
  Map<String, Object?> toJson() => {'id': question.id, 'selected': selected};
}

class Question {
  Question._(
    this.id,
    this.prompt,
    this.options,
    this.correct,
    this.explanation,
  );
  final String id;
  final Field prompt;
  final Map<String, Field> options;
  final String correct;
  final Field explanation;

  factory Question.fromJson(Map<String, dynamic> data, {bool forTest = false}) {
    Field field(String key) => (
      text: (data[key] as String? ?? '').trim(),
      mode: data['${key}Mode'] as String? ?? 'text',
    );
    final keys = {
      for (final k in ['A', 'B', 'C', 'D']) k: field('option$k'),
    };
    final q = Question._(
      data['id'] as String,
      field('question'),
      keys,
      forTest ? '' : (data['correctAnswer'] as String).toUpperCase(),
      forTest ? (text: '', mode: 'text') : field('explanation'),
    );
    if (q.id.isEmpty ||
        q.prompt.text.isEmpty ||
        (!forTest && !keys.containsKey(q.correct)) ||
        keys.values.any((entry) => entry.text.isEmpty)) {
      throw const FormatException('Invalid quiz question');
    }
    return q;
  }
}

typedef ReadingStory = ({String id, String title});
typedef Exam = ({String code, String title, String term});
typedef Challenge = ({String date, int? best});

class QuizRound {
  QuizRound({
    required this.questions,
    required this.subject,
    required this.grade,
    required this.name,
    required this.studentId,
    required int goal,
    this.practice = false,
    this.story,
    this.daily,
    this.exam,
  }) : goal = math.min(goal, questions.length);

  final String name, studentId, subject;
  final int grade, goal;
  final List<Question> questions;
  final bool practice;
  final ReadingStory? story;
  final Challenge? daily;
  final Exam? exam;
  bool get standard => story == null && daily == null && exam == null;
  String get mode => story != null
      ? 'comprehension'
      : daily != null
      ? 'daily'
      : 'quiz';
  String get endpoint => exam != null
      ? '/api/tests/${exam!.code}/submit'
      : '/api/${daily != null ? 'daily-challenge' : mode}/submit';
  final List<Choice> answers = [];
  final String attemptId = _newId();
  int get score => answers.where((item) => item.correct).length;
  int get percent => (score * 100 / questions.length).round();
  List<Question> get wrong => [
    for (final item in answers)
      if (!item.correct) item.question,
  ];

  QuizRound retry() => QuizRound(
    questions: wrong,
    subject: subject,
    grade: grade,
    name: name,
    studentId: studentId,
    goal: goal,
    practice: true,
  );

  Map<String, Object?> submission() => exam != null
      ? {
          'name': name,
          'attemptId': attemptId,
          if (studentId.isNotEmpty) 'studentId': studentId,
          'answers': {
            for (final choice in answers) choice.question.id: choice.selected,
          },
        }
      : {
          'subject': subject,
          'grade': grade,
          if (standard) 'goal': goal,
          if (story != null) 'passageId': story!.id,
          if (daily != null) 'date': daily!.date,
          'mode': mode,
          'attemptId': attemptId,
          'answers': [for (final answer in answers) answer.toJson()],
        };

  static String _newId() {
    final random = math.Random.secure();
    return List.generate(
      16,
      (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0'),
    ).join();
  }
}

String resultMessage(int percent) => switch (percent) {
  >= 90 => 'Amazing Genius',
  >= 70 => 'Great Job',
  >= 50 => 'Good Try',
  _ => 'Keep Practicing',
};
