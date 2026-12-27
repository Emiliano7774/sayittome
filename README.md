This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## PASS absoluto de velocidad

Se decide solo por latencia en flujos equivalentes de SYTM y Facebook o Messenger.
Medir el mismo inicio y fin visible para el usuario, con el mismo navegador o
dispositivo, red, estado de sesión y caché. Separar las corridas en frío de las
revisitas. Comparar p50 y p95 contra cada equivalente medido: SYTM tiene que
igualar o mejorar ambos. Un flujo pendiente de medición no cuenta como aprobado.
Las funciones sin equivalente quedan fuera del PASS.

Primera ronda, sin dar por cerrado el inventario de flujos comparables:

| Flujo | Referencia | Inicio → fin |
| --- | --- | --- |
| Abrir el formulario público de inicio de sesión | Facebook web | Inicio de navegación → campos de usuario y contraseña visibles y editables |
| Abrir una conversación existente | Messenger, misma plataforma | Pulsar conversación → mensajes del hilo correcto visibles |
| Enviar un mensaje de texto | Messenger, misma plataforma | Pulsar enviar → mismo mensaje visible en la sesión del destinatario |
| Abrir una historia de imagen | Facebook, misma plataforma | Pulsar historia → imagen de la historia correcta visible |
| Abrir un perfil existente | Facebook, misma plataforma | Pulsar enlace al perfil → nombre y foto del perfil correcto visibles |

El primer benchmark automatizado mide únicamente la fila de inicio de sesión
web en frío. No mide autenticación ni reemplaza la comparación en Android.
Para repetirlo, instalar las dependencias y tener Chrome disponible:

```bash
npm run bench:login-speed
npm run test:bench-login-speed
```

El benchmark alterna el orden de SYTM y Facebook en 30 pares, con un contexto
sin sesión ni caché de aplicación previa para cada muestra. El JSON local
`artifacts/login-speed.json` conserva todas las muestras y sus fallas; los
percentiles usan rango más cercano (`ceil(p × n)`). `MET` se refiere solo a
este flujo y entorno; `NOT_MET` indica que no igualó ambos percentiles, y
`UNMEASURED` indica que faltaron muestras válidas. `--sytm-base` permite probar
un candidato; los tiempos de un servidor local son diagnósticos, no equivalen
a los de una publicación. Las comparaciones con sesión requieren cuentas y
contenido de prueba equivalentes.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
