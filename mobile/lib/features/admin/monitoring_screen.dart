import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/quiz_card.dart';
import 'admin_common.dart';

class MonitoringScreen extends StatefulWidget {
  const MonitoringScreen({super.key, required this.site});
  final QuizSite site;
  @override
  State<MonitoringScreen> createState() => _MonitoringScreenState();
}

class _MonitoringScreenState extends AdminState<MonitoringScreen> {
  Json? _data;

  @override
  void initState() {
    super.initState();
    _refresh();
  }

  Future<void> _refresh() => run(() async {
    _data = await widget.site.api('/api/admin/monitoring');
  });

  Widget _row(String label, int count) => Row(
    children: [
      Expanded(child: Text(label, style: QuizTheme.body)),
      Text('$count', style: QuizTheme.heading),
    ],
  );

  @override
  Widget build(BuildContext context) {
    final data = _data;
    return listPage(
      title: 'Service monitoring',
      refresh: _refresh,
      children: [
        if (data != null) ...[
          if (data['environment'] is String)
            Text(
              (data['environment'] as String).toUpperCase(),
              style: QuizTheme.heading,
            ),
          Text(
            "${data['from']} – ${data['through']} UTC",
            style: QuizTheme.body,
          ),
          Text(
            "${data['limiter']} rate limits · App reporting ${data['enabled'] == true ? 'enabled' : 'off'}",
            style: QuizTheme.body,
          ),
          QuizCard(
            child: Column(
              spacing: 8,
              children: [
                for (final stat in data['stats']) _row(stat[0], stat[1]),
              ],
            ),
          ),
          const Text('Reports by source', style: QuizTheme.heading),
          const Text(
            'Repeated errors are grouped per session. App reports are anonymous and unverified.',
            style: QuizTheme.body,
          ),
          if ((data['events'] as List).isEmpty)
            const Text('No events recorded this week.', style: QuizTheme.body),
          for (final item in data['events'])
            QuizCard(
              child: _row(
                "${item['event'].replaceAll('_', ' ')}\n${item['platform']} · ${item['area']}",
                item['count'],
              ),
            ),
        ],
      ],
    );
  }
}
