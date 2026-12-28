import polygonClipping from 'polygon-clipping';
onmessage = ({ data }) => {
  const t = performance.now();
  const r = polygonClipping.difference(data.subject, ...data.holes);
  postMessage({ ms: Math.round(performance.now() - t), polygons: r.length });
};
