import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/analytics/interaction_logger.dart';
import '../../core/providers.dart';
import '../../core/widgets/catalog_card.dart';
import '../../core/widgets/widgets.dart';
import '../../data/catalog.dart';

class ForYouSection extends ConsumerStatefulWidget {
  const ForYouSection({super.key});
  @override
  ConsumerState<ForYouSection> createState() => _ForYouSectionState();
}

class _ForYouSectionState extends ConsumerState<ForYouSection> {
  String city = supportedCities.first.api;
  bool rain = false;
  final hidden = <String>{};

  @override
  void initState() {
    super.initState();
    final saved = ref.read(sharedPrefsProvider).getString('for_you_city');
    if (supportedCities.any((option) => option.api == saved)) city = saved!;
  }

  @override
  Widget build(BuildContext context) {
    final args = (city: city, weather: rain ? 'rain' : 'auto');
    final result = ref.watch(forYouProvider(args));
    final c = context.vc;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Padding(
          padding: const EdgeInsets.fromLTRB(
              VSpace.gutter, VSpace.lg, VSpace.gutter, VSpace.sm),
          child: Row(children: [
            Expanded(child: Text('Dành cho bạn', style: context.tt.titleLarge)),
            IconButton(
                tooltip: 'Vì sao có gợi ý này?',
                icon: const Icon(Icons.info_outline),
                onPressed: () {
                  final data = result.valueOrNull;
                  showModalBottomSheet<void>(
                      context: context,
                      isScrollControlled: true,
                      showDragHandle: true,
                      useSafeArea: true,
                      builder: (context) => SingleChildScrollView(
                            padding: const EdgeInsets.all(VSpace.gutter),
                            child: Column(
                                mainAxisSize: MainAxisSize.min,
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text('Vì sao có gợi ý này?',
                                      style: context.tt.titleLarge),
                                  const Text(
                                      'VivuGo sử dụng mô hình tự huấn luyện để xếp hạng gợi ý.'),
                                  if (data?.modelVersion != null)
                                    Text('Phiên bản: ${data!.modelVersion}'),
                                  for (final reason
                                      in (data?.items ?? <CatalogItem>[])
                                          .expand((i) =>
                                              i.personalization?.reasons ??
                                              <String>[])
                                          .toSet())
                                    Text('• $reason'),
                                  const SizedBox(height: VSpace.lg),
                                ]),
                          ));
                }),
          ])),
      Padding(
          padding: const EdgeInsets.symmetric(horizontal: VSpace.gutter),
          child: result.maybeWhen(
              data: (data) => data.personalized
                  ? Text('Dựa trên sở thích và hoạt động của bạn',
                      style:
                          context.tt.bodyMedium?.copyWith(color: c.textMuted))
                  : Material(
                      color: Colors.transparent,
                      child: InkWell(
                          onTap: () => context.push('/survey'),
                          child: Text(
                              'Gợi ý nổi bật · Làm khảo sát để cá nhân hoá',
                              style: context.tt.bodyMedium
                                  ?.copyWith(color: c.primaryText)))),
              orElse: () => const SizedBox.shrink())),
      SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(
              horizontal: VSpace.gutter, vertical: VSpace.sm),
          child: Row(children: [
            for (final option in supportedCities)
              Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: VChip(
                      label: option.label,
                      selected: city == option.api,
                      onTap: () => setState(() {
                            city = option.api;
                            ref
                                .read(sharedPrefsProvider)
                                .setString('for_you_city', city);
                            hidden.clear();
                          }))),
            Row(mainAxisSize: MainAxisSize.min, children: [
              const Icon(Icons.umbrella_outlined, size: 20),
              const SizedBox(width: 4),
              const Text('Trời mưa'),
              Material(
                  color: Colors.transparent,
                  child: Switch(value: rain, onChanged: (value) => setState(() {
                    rain = value;
                    hidden.clear();
                  }))),
            ]),
          ])),
      result.when(
        loading: () => const Padding(
            padding: EdgeInsets.symmetric(horizontal: VSpace.gutter),
            child: Skeleton(width: 220, height: 230)),
        error: (_, __) => Padding(
            padding: const EdgeInsets.symmetric(horizontal: VSpace.gutter),
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('Chưa tải được gợi ý.'),
              TextButton(
                  onPressed: () => ref.invalidate(forYouProvider(args)),
                  child: const Text('Thử lại'))
            ])),
        data: (data) {
          final items =
              data.items.where((item) => !hidden.contains(item.id)).toList();
          if (items.isEmpty) {
            return const Padding(
                padding: EdgeInsets.all(VSpace.gutter),
                child: Text('Chưa có gợi ý phù hợp.'));
          }
          return SizedBox(
              height: 350,
              child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  padding:
                      const EdgeInsets.symmetric(horizontal: VSpace.gutter),
                  itemCount: items.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 12),
                  itemBuilder: (context, i) {
                    final item = items[i];
                    void dismiss() {
                      setState(() => hidden.add(item.id));
                      ref.read(interactionLoggerProvider).log(
                          entityType: item.type.api,
                          entityId: item.id,
                          event: 'dismiss',
                          surface: 'for_you',
                          modelVersion: item.personalization?.modelVersion ??
                              data.modelVersion,
                          context: {
                            'city': city,
                            'weather': args.weather,
                            if (data.requestId != null)
                              'rec_request_id': data.requestId
                          });
                      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
                          content: Text('Đã ẩn — VivuGo sẽ gợi ý khác')));
                    }

                    return ImpressionTracker(
                        key: ValueKey('${data.requestId}-${item.id}'),
                        entityType: item.type.api,
                        entityId: item.id,
                        surface: 'for_you',
                        city: city,
                        position: i,
                        requestId: data.requestId,
                        modelVersion: item.personalization?.modelVersion ??
                            data.modelVersion,
                        child: SizedBox(
                            width: 220,
                            child: Stack(children: [
                              GestureDetector(
                                  onLongPress: dismiss,
                                  child: VCard(
                                      padding: EdgeInsets.zero,
                                      onTap: () =>
                                          openCatalogItem(context, item),
                                      child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            NetImage(item.coverUrl,
                                                width: 220,
                                                height: 120,
                                                placeholderIcon:
                                                    item.type.icon),
                                            Expanded(
                                              child: SingleChildScrollView(
                                                padding:
                                                    const EdgeInsets.all(10),
                                                child: Column(
                                                    crossAxisAlignment:
                                                        CrossAxisAlignment
                                                            .start,
                                                    children: [
                                                      Text(item.name,
                                                          maxLines: 1,
                                                          overflow: TextOverflow
                                                              .ellipsis,
                                                          style: context
                                                              .tt.titleSmall),
                                                      Text(item.type.label,
                                                          maxLines: 1,
                                                          overflow: TextOverflow
                                                              .ellipsis,
                                                          style: context
                                                              .tt.bodySmall),
                                                      RatingPill(
                                                          rating: item.rating,
                                                          count:
                                                              item.reviewCount),
                                                      if (sourceDisplayLabel(item.sourceKind) !=
                                                          null)
                                                        Text(
                                                            'Nguồn: ${sourceDisplayLabel(item.sourceKind)}',
                                                            maxLines: 1,
                                                            overflow:
                                                                TextOverflow
                                                                    .ellipsis,
                                                            style: context
                                                                .tt.bodySmall),
                                                      if (item.personalization
                                                              ?.matchPercent !=
                                                          null)
                                                        _ReasonLabel(
                                                            'Phù hợp ${item.personalization!.matchPercent}%'),
                                                      for (final reason in item
                                                              .personalization
                                                              ?.reasons
                                                              .take(2) ??
                                                          const <String>[])
                                                        _ReasonLabel(reason),
                                                    ]),
                                              ),
                                            ),
                                          ]))),
                              Positioned(
                                  right: 0,
                                  top: 0,
                                  child: IconButton(
                                      tooltip: 'Không quan tâm',
                                      onPressed: dismiss,
                                      icon: Icon(Icons.cancel,
                                          color: c.primaryText))),
                            ])));
                  }));
        },
      ),
    ]);
  }
}

class _ReasonLabel extends StatelessWidget {
  const _ReasonLabel(this.label);
  final String label;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(top: 4),
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        decoration: BoxDecoration(
          color: context.vc.primarySoft,
          borderRadius: BorderRadius.circular(VRadius.pill),
        ),
        child: Text(label,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style:
                context.tt.labelSmall?.copyWith(color: context.vc.primaryText)),
      );
}
