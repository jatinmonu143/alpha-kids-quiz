import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/player_fields.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';
import 'admin_common.dart';

abstract class AdminLibrary<T extends StatefulWidget> extends AdminState<T> {
  QuizSite get site;
  String get endpoint;
  String get collection;
  String get searchHint;
  Widget row(Json item);

  final _search = TextEditingController();
  final _heading = GlobalKey();
  List<Json> _items = [];
  int _page = 1, _pages = 1;
  int? _total;

  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> load({int? page, bool reset = false}) => run(() async {
    if (reset) _search.clear();
    final data = await site.api(
      endpoint,
      query: {
        'page': (reset ? 1 : page ?? _page).toString(),
        if (collection == 'passages') 'take': '10',
        if (_search.text.trim().isNotEmpty) 'search': _search.text.trim(),
      },
    );
    _items = List<Json>.from(data[collection]);
    _page = data['page'] as int;
    _pages = data['pages'] as int;
    _total = data['total'] as int;
    if (page != null || reset) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final target = _heading.currentContext;
        if (target != null) Scrollable.ensureVisible(target);
      });
    }
  });

  Future<void> delete(Json item, String label, String detail) async {
    if (!await confirm(
      'Delete $label?',
      "“${item['title']}”\n\n$detail",
      'Delete',
      destructive: true,
    )) {
      return;
    }
    await run(() async {
      final response = await site.api(
        "$endpoint/${item['id']}",
        method: 'DELETE',
      );
      if (response['ok'] != true) throw const FormatException();
    }, notify: true);
    if (!mounted || error != null) return;
    message('Deleted “${item['title']}”.');
    await load();
  }

  void _apply() {
    FocusScope.of(context).unfocus();
    load(page: 1);
  }

  List<Widget> library(String title) => [
    QuizCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 10,
        children: [
          QuizTextField(
            controller: _search,
            label: 'Search $collection',
            hint: searchHint,
            type: TextInputType.text,
            maxLength: 100,
            onSubmitted: (_) => _apply(),
          ),
          Wrap(
            spacing: 12,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              QuizButton(label: 'Search', compact: true, onPressed: _apply),
              TextButton(
                onPressed: () => load(reset: true),
                child: const Text('Reset', style: fieldLabel),
              ),
            ],
          ),
        ],
      ),
    ),
    Text(
      _total == null ? title : '$title ($_total)',
      key: _heading,
      style: QuizTheme.heading,
    ),
    if (_total == 0)
      Text(
        _search.text.trim().isEmpty
            ? 'No $collection yet.'
            : 'No matching $collection.',
        style: QuizTheme.body,
      ),
    for (final item in _items) row(item),
    if (_pages > 1)
      Row(
        children: [
          IconButton(
            tooltip: 'Previous page',
            onPressed: _page > 1 ? () => load(page: _page - 1) : null,
            icon: const Icon(Icons.chevron_left),
          ),
          Expanded(
            child: Text(
              'Page $_page of $_pages',
              textAlign: TextAlign.center,
              style: QuizTheme.body,
            ),
          ),
          IconButton(
            tooltip: 'Next page',
            onPressed: _page < _pages ? () => load(page: _page + 1) : null,
            icon: const Icon(Icons.chevron_right),
          ),
        ],
      ),
  ];
}
