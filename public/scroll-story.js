(()=>{'use strict';
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const overview=document.querySelector('[data-cap-overview]');if(overview&&!reduced.matches&&'IntersectionObserver'in window){const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){overview.classList.add('is-seen');observer.disconnect()}},{threshold:.18});observer.observe(overview)}
})();