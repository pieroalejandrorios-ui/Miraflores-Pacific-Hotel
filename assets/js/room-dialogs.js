/* Galerías independientes de la sesión y de las solicitudes de reserva. */
(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  document.querySelectorAll('.room-dialog').forEach(dialog => {
    const slides = dialog.querySelector('.room-slides');
    const count = slides.children.length;
    const previous = dialog.querySelector('[data-room-prev]');
    const next = dialog.querySelector('[data-room-next]');
    const counter = dialog.querySelector('[data-room-counter]');
    let opener;
    let frame;
    const currentIndex = () => Math.max(0, Math.min(count - 1, Math.round(slides.scrollLeft / (slides.clientWidth || 1))));
    function update() {
      const index = currentIndex();
      counter.textContent = `${index + 1} / ${count}`;
      previous.disabled = index === 0;
      next.disabled = index === count - 1;
    }
    function goTo(index) {
      slides.scrollTo({left: Math.max(0, Math.min(count - 1, index)) * slides.clientWidth, behavior: reduceMotion.matches ? 'instant' : 'smooth'});
    }
    document.querySelectorAll(`[aria-controls="${dialog.id}"][data-room-open]`).forEach(button => {
      button.addEventListener('click', () => {
        if (dialog.open) return;
        opener = button;
        dialog.showModal();
        document.documentElement.classList.add('room-modal-open');
        slides.scrollTo({left: 0, behavior: 'instant'});
        update();
      });
    });
    previous.addEventListener('click', () => goTo(currentIndex() - 1));
    next.addEventListener('click', () => goTo(currentIndex() + 1));
    slides.addEventListener('scroll', () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    }, {passive: true});
    slides.addEventListener('keydown', event => {
      const changes = {ArrowLeft: currentIndex() - 1, ArrowRight: currentIndex() + 1, Home: 0, End: count - 1};
      if (!(event.key in changes)) return;
      event.preventDefault();
      goTo(changes[event.key]);
    });
    // El desplazamiento táctil es nativo; el ratón permite arrastrar la galería.
    let drag;
    slides.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      drag = {x: event.clientX, left: slides.scrollLeft};
      slides.setPointerCapture(event.pointerId);
      slides.classList.add('is-dragging');
      event.preventDefault();
    });
    slides.addEventListener('pointermove', event => {
      if (drag) slides.scrollLeft = drag.left + drag.x - event.clientX;
    });
    const finishDrag = () => {
      if (!drag) return;
      drag = undefined;
      slides.classList.remove('is-dragging');
      goTo(currentIndex());
    };
    slides.addEventListener('pointerup', finishDrag);
    slides.addEventListener('pointercancel', finishDrag);
    slides.addEventListener('lostpointercapture', finishDrag);
    dialog.querySelector('[data-room-close]').addEventListener('click', () => dialog.close());
    let startedOutside = false;
    dialog.addEventListener('pointerdown', event => { startedOutside = event.target === dialog; });
    dialog.addEventListener('click', event => {
      if (startedOutside && event.target === dialog) dialog.close();
      startedOutside = false;
    });
    dialog.addEventListener('close', () => {
      finishDrag();
      document.documentElement.classList.remove('room-modal-open');
      opener?.focus({preventScroll: true});
    });
    new ResizeObserver(() => {
      if (dialog.open) {
        const index = Number(counter.textContent.split('/')[0]) - 1;
        slides.scrollTo({left: index * slides.clientWidth, behavior: 'instant'});
        update();
      }
    }).observe(slides);
  });
})();
