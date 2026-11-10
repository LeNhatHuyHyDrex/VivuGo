import 'package:flutter/material.dart';
import 'package:smooth_page_indicator/smooth_page_indicator.dart';

import '../../../core/widgets/widgets.dart';
import '../../../data/catalog.dart';

/// Real photos only, cover first (matches CatalogCard's Hero image).
List<String> galleryUrls(CatalogItem item) {
  final cover = item.coverUrl;
  final rest = item.media.map((m) => m.url).where((u) => u != cover);
  return [if (cover.isNotEmpty) cover, ...rest];
}

/// Swipeable header gallery. The first page carries the `catalog-<id>` Hero.
class HeaderGallery extends StatefulWidget {
  const HeaderGallery({super.key, required this.item});
  final CatalogItem item;

  @override
  State<HeaderGallery> createState() => _HeaderGalleryState();
}

class _HeaderGalleryState extends State<HeaderGallery> {
  final _controller = PageController();
  int _page = 0;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final urls = galleryUrls(widget.item);
    final heroTag = 'catalog-${widget.item.id}';
    if (urls.isEmpty) {
      return Hero(
        tag: heroTag,
        child: NetImage('',
            width: double.infinity,
            height: double.infinity,
            placeholderIcon: widget.item.type.icon),
      );
    }
    return Stack(fit: StackFit.expand, children: [
      PageView.builder(
        controller: _controller,
        itemCount: urls.length,
        onPageChanged: (i) => setState(() => _page = i),
        itemBuilder: (context, i) {
          final image = NetImage(urls[i],
              width: double.infinity,
              height: double.infinity,
              placeholderIcon: widget.item.type.icon);
          return GestureDetector(
            onTap: () => openPhotoViewer(context, urls, i,
                heroTag: i == 0 ? heroTag : null),
            child: i == 0 ? Hero(tag: heroTag, child: image) : image,
          );
        },
      ),
      const IgnorePointer(
          child: DecoratedBox(
              decoration: BoxDecoration(gradient: VBrand.heroScrim))),
      if (urls.length > 1)
        Positioned(
          bottom: 28,
          left: 0,
          right: 0,
          child: Center(
            child: SmoothPageIndicator(
              controller: _controller,
              count: urls.length,
              effect: const ExpandingDotsEffect(
                dotWidth: 7,
                dotHeight: 7,
                spacing: 5,
                expansionFactor: 3,
                activeDotColor: Colors.white,
                dotColor: Colors.white54,
              ),
            ),
          ),
        ),
      if (urls.length > 1)
        Positioned(
          right: 14,
          bottom: 22,
          child: VBadge('${_page + 1}/${urls.length}',
              icon: Icons.photo_library_outlined, onImage: true),
        ),
    ]);
  }
}

void openPhotoViewer(BuildContext context, List<String> urls, int initial,
    {String? heroTag}) {
  Navigator.of(context, rootNavigator: true).push(PageRouteBuilder(
    opaque: false,
    barrierColor: Colors.black,
    transitionDuration: const Duration(milliseconds: 250),
    pageBuilder: (_, __, ___) =>
        PhotoViewer(urls: urls, initial: initial, heroTag: heroTag),
    transitionsBuilder: (_, anim, __, child) =>
        FadeTransition(opacity: anim, child: child),
  ));
}

/// Fullscreen swipe + pinch-zoom viewer.
class PhotoViewer extends StatefulWidget {
  const PhotoViewer(
      {super.key, required this.urls, this.initial = 0, this.heroTag});
  final List<String> urls;
  final int initial;
  final String? heroTag;

  @override
  State<PhotoViewer> createState() => _PhotoViewerState();
}

class _PhotoViewerState extends State<PhotoViewer> {
  late final PageController _controller =
      PageController(initialPage: widget.initial);
  late int _page = widget.initial;
  bool _zoomed = false;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: Colors.black,
        body: Stack(children: [
          PageView.builder(
            controller: _controller,
            physics: _zoomed ? const NeverScrollableScrollPhysics() : null,
            itemCount: widget.urls.length,
            onPageChanged: (i) => setState(() => _page = i),
            itemBuilder: (_, i) {
              final image = NetImage(widget.urls[i],
                  fit: BoxFit.contain,
                  width: double.infinity,
                  height: double.infinity);
              return _ZoomPage(
                onZoomChanged: (z) {
                  if (z != _zoomed) setState(() => _zoomed = z);
                },
                child: i == widget.initial && widget.heroTag != null
                    ? Hero(tag: widget.heroTag!, child: image)
                    : image,
              );
            },
          ),
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(VSpace.sm),
              child: Row(children: [
                VIconButton(
                    icon: Icons.close_rounded,
                    onImage: true,
                    tooltip: 'Đóng',
                    onPressed: () => Navigator.of(context).pop()),
                const Spacer(),
                if (widget.urls.length > 1)
                  VBadge('${_page + 1}/${widget.urls.length}', onImage: true),
              ]),
            ),
          ),
        ]),
      );
}

class _ZoomPage extends StatefulWidget {
  const _ZoomPage({required this.child, required this.onZoomChanged});
  final Widget child;
  final ValueChanged<bool> onZoomChanged;

  @override
  State<_ZoomPage> createState() => _ZoomPageState();
}

class _ZoomPageState extends State<_ZoomPage> {
  final _transform = TransformationController();

  @override
  void dispose() {
    _transform.dispose();
    super.dispose();
  }

  void _report() =>
      widget.onZoomChanged(_transform.value.getMaxScaleOnAxis() > 1.01);

  @override
  Widget build(BuildContext context) => GestureDetector(
        onDoubleTap: () {
          _transform.value = Matrix4.identity();
          _report();
        },
        child: InteractiveViewer(
          transformationController: _transform,
          minScale: 1,
          maxScale: 4,
          onInteractionEnd: (_) => _report(),
          child: widget.child,
        ),
      );
}
