export const metadata = {
  title: 'Húsavík Skate 3D',
  description: 'Þrívíddar hjólabrettaleikur um Húsavík',
};

const importMapJson = JSON.stringify({
  imports: {
    three: 'https://unpkg.com/three@0.170.0/build/three.module.js',
    'three/addons/': 'https://unpkg.com/three@0.170.0/examples/jsm/',
  },
});

export default function RootLayout({ children }) {
  return (
    <html lang="is">
      <head>
        <link rel="stylesheet" href="/style.css" />
        <script
          type="importmap"
          dangerouslySetInnerHTML={{ __html: importMapJson }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
