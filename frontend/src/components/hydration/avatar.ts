/**
 * Renders the author avatar with DaisyUI's classes, falling back to initials
 * when the image does not load.
 */
export function initAvatar(el: HTMLElement): (() => void) | void {
  const img = el.querySelector<HTMLImageElement>('img');
  if (!img) return;

  const frame = document.createElement('div');
  frame.className = 'size-16 bg-neutral text-neutral-content';
  img.replaceWith(frame);
  frame.append(img);
  el.classList.add('avatar');

  const showInitials = () => {
    const initials = document.createElement('span');
    initials.className = 'text-sm font-medium';
    initials.textContent = img.alt
      .split(' ')
      .map(n => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
    el.classList.add('avatar-placeholder');
    img.replaceWith(initials);
  };

  if (img.complete && img.naturalWidth === 0) {
    showInitials();
    return;
  }
  img.addEventListener('error', showInitials, {once: true});
  return () => img.removeEventListener('error', showInitials);
}
