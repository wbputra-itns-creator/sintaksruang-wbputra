// Isi pustaka public/lib/three-presentasi.min.js (three.js 0.187.0, MIT): hanya kelas yang dipakai app32_presentasi.js.
// Membuat ulang: npm i --no-save three@0.187.0 esbuild
//   npx esbuild dev/three-presentasi.entry.js --bundle --minify --format=esm --legal-comments=eof --outfile=public/lib/three-presentasi.min.js
export { Scene, WebGLRenderer, PerspectiveCamera, HemisphereLight, DirectionalLight, BufferGeometry, Float32BufferAttribute, MeshBasicMaterial, MeshStandardMaterial, LineBasicMaterial, Line, LineSegments, Mesh, Group, InstancedMesh, IcosahedronGeometry, Matrix4, Vector2, Vector3, ShapeUtils, DoubleSide, Color, SRGBColorSpace } from 'three';
export { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
