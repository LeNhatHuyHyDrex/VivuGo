import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/widgets/catalog_card.dart';
import '../../core/widgets/widgets.dart';
import '../../data/catalog.dart';

/// "Gợi ý nổi bật": sights, stays and restaurants in turn, the best known first.
class FeaturedSection extends ConsumerStatefulWidget {
  const FeaturedSection({super.key});
  @override
  ConsumerState<FeaturedSection> createState() => _FeaturedSectionState();
}

class _FeaturedSectionState extends ConsumerState<FeaturedSection> {
  final _pages = PageController(viewportFraction: 0.78);

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final items = ref.watch(featuredProvider).valueOrNull ?? const [];
    if (items.isEmpty) return const SizedBox.shrink();
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Padding(
          padding: const EdgeInsets.fromLTRB(
              VSpace.gutter, VSpace.lg, VSpace.gutter, VSpace.sm),
          child: Text('Gợi ý nổi bật', style: context.tt.titleLarge)),
      SizedBox(
          height: 250,
          child: PageView.builder(
              controller: _pages,
              itemCount: items.length,
              itemBuilder: (context, i) {
                final item = items[i];
                return Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 6),
                    child: VCard(
                        padding: EdgeInsets.zero,
                        onTap: () => openCatalogItem(context, item),
                        child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Expanded(
                                  child: NetImage(item.coverUrl,
                                      width: double.infinity,
                                      placeholderIcon: item.type.icon)),
                              Padding(
                                  padding: const EdgeInsets.all(12),
                                  child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(item.name,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: context.tt.titleSmall),
                                        const SizedBox(height: 4),
                                        Row(children: [
                                          Expanded(
                                              child: Text(item.type.label,
                                                  maxLines: 1,
                                                  overflow:
                                                      TextOverflow.ellipsis,
                                                  style: context.tt.bodySmall)),
                                          RatingPill(
                                              rating: item.rating,
                                              count: item.reviewCount),
                                        ]),
                                      ])),
                            ])));
              })),
    ]);
  }
}
