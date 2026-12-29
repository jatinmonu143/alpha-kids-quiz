import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/player_fields.dart';
import '../../widgets/quiz_button.dart';
import '../educator/educator_forms.dart';
import '../educator/test_details.dart';
import '../quiz/quiz_field.dart';
import '../tests/report_screen.dart';
import 'admin_common.dart';
import 'admin_library.dart';
import 'test_editor.dart';

class AdminTestsScreen extends StatefulWidget {
  const AdminTestsScreen({super.key, required this.site});
  final QuizSite site;

  @override
  State<AdminTestsScreen> createState() => _TestsState();
}

class _TestsState extends AdminLibrary<AdminTestsScreen> {
  @override
  QuizSite get site => widget.site;
  @override
  String get endpoint => '/api/admin/tests';
  @override
  String get collection => 'tests';
  @override
  String get searchHint => 'Title, subject or access code';

  Future<void> _view(
    String id, {
    CreatedTest? created,
    bool results = false,
  }) async {
    await Navigator.push<void>(
      context,
      MaterialPageRoute(
        builder: (_) => TestDetails(
          site: site,
          id: id,
          admin: true,
          resultsOnly: results,
          newCode: created?.code,
          fallback: created?.fallback ?? false,
        ),
      ),
    );
    if (mounted && ModalRoute.of(context)!.isCurrent) {
      await load(reset: created != null);
    }
  }

  Future<void> _create({required bool ai}) async {
    final test = await Navigator.push<CreatedTest>(
      context,
      MaterialPageRoute(
        builder: (_) => ai
            ? CreateTestScreen(site: site, ai: true, admin: true)
            : AdminTestEditor(site: site),
      ),
    );
    if (test != null && mounted) await _view(test.id, created: test);
  }

  Future<void> _edit(Json item) async {
    Json? detail;
    await run(() async {
      detail = await site.api(
        "$endpoint/${item['id']}",
        query: {'includeQuestions': '1', 'pool': '0'},
      );
    }, notify: true);
    if (!mounted || detail == null || !ModalRoute.of(context)!.isCurrent) {
      return;
    }
    if (await edit(AdminTestEditor(site: site, detail: detail)) && mounted) {
      message('Test updated. The access code stays the same.');
      await load();
    }
  }

  @override
  Widget build(BuildContext context) => listPage(
    title: 'Tests',
    refresh: load,
    children: [
      const Text('Create term tests and view results.', style: QuizTheme.body),
      QuizButton(
        label: 'Create AI Test',
        color: ink,
        onPressed: () => _create(ai: true),
      ),
      QuizButton(
        label: 'Create Manual Test',
        onPressed: () => _create(ai: false),
      ),
      ...library('Term Tests'),
    ],
  );

  @override
  Widget row(Json item) => AdminRow(
    actions: [
      QuizButton(
        label: 'View',
        compact: true,
        onPressed: () => _view(item['id']),
      ),
      QuizButton(label: 'Edit', compact: true, onPressed: () => _edit(item)),
      QuizButton(
        label: 'Results',
        compact: true,
        onPressed: () => _view(item['id'], results: true),
      ),
      IconButton(
        tooltip: 'Delete test',
        onPressed: () => delete(
          item,
          'test',
          "Code ${item['accessCode']} will stop working and all submissions will be permanently deleted. Questions will stay in the bank.",
        ),
        icon: const Icon(Icons.delete_outline, color: Colors.white),
      ),
    ],
    children: [
      Text(testDetails(item), style: fieldLabel),
      Text(item['title'], style: QuizTheme.heading),
      SelectableText(
        item['pendingReview'] == true
            ? 'Awaiting review'
            : "Code ${item['accessCode']}",
        style: QuizTheme.heading.copyWith(color: Colors.amberAccent),
      ),
      if (item['creatorEmail'] != null)
        Text(item['creatorEmail'], style: QuizTheme.body),
      Text(
        "${item['questionCount']} questions · ${item['submissions']} ${item['submissions'] == 1 ? 'submission' : 'submissions'}",
        style: QuizTheme.body,
      ),
    ],
  );
}
