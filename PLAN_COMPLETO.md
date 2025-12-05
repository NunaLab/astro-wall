# Astro Wall - Plan Completo de Desarrollo

## La Primera Valla Publicitaria Descentralizada en Stellar/Soroban

---

## 1. Resumen Ejecutivo

### Oportunidad Identificada

**Astro Wall tiene una oportunidad ÚNICA:**

| Factor | Detalle |
|--------|---------|
| **First-mover** | NO existe ningún proyecto de pixel wall en Stellar/Soroban |
| **Timing perfecto** | Soroban mainnet lanzado Feb 2024, ecosistema en crecimiento |
| **Funding disponible** | $100M Soroban Adoption Fund + Stellar Community Fund |
| **Ventajas técnicas** | Fees ~$0.003/tx, finalidad 3-5 segundos |

### Proyectos Analizados y Lecciones

| Proyecto | Qué Funcionó | Qué NO Funcionó | Lección para Astro Wall |
|----------|--------------|-----------------|-------------------------|
| **Million Dollar Homepage** | Viralidad, narrativa personal, escasez | Link rot (22% enlaces rotos), copycats fallaron | Blockchain = permanencia. Necesitas diferenciador |
| **BitPixels (Avalanche)** | Sistema de renta on-chain, royalties | Solo 47% vendido, proyecto abandonado | La renta es atractiva pero requiere mercado activo |
| **Bitmap (Bitcoin)** | Comunidad sin CEO, non-arbitrary data | Complejo de explicar, sin canvas visual | Simplifica la narrativa, visual desde día 1 |
| **Decentraland/Sandbox** | $1.4B en ventas (2021) | -95% precio de tierras, solo 38 usuarios activos | EVITAR burbuja especulativa, utilidad real |
| **r/place (Reddit)** | 100M+ usuarios, colaboración viral | No blockchain, temporal, bots | Cooldowns, eventos, documentar "pixel wars" |
| **CryptoPunks** | $2.4B trading volume, status cultural | Solo avatares sin utilidad | Escasez + free mint = fórmula mágica |

---

## 2. Arquitectura Técnica Recomendada

### 2.1 Stack Tecnológico

```
┌─────────────────────────────────────────────────────────────────┐
│                         FRONTEND                                │
├─────────────────────────────────────────────────────────────────┤
│  Next.js 14 + React + TypeScript                               │
│  stellar-sdk (JavaScript SDK oficial)                          │
│  WebGL para canvas (1M+ píxeles)                               │
│  Privy/Dynamic para embedded wallets + social login            │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      SMART CONTRACTS                            │
├─────────────────────────────────────────────────────────────────┤
│  Soroban (Rust) - Arquitectura Modular:                        │
│  ┌──────────────────┐  ┌──────────────────┐                    │
│  │ PixelGridCore    │  │ PixelGridRental  │                    │
│  │ - Ownership      │  │ - ERC-4907 like  │                    │
│  │ - Chunking 16x16 │  │ - Escrow         │                    │
│  │ - Fusión pixels  │  │ - Marketplace    │                    │
│  └──────────────────┘  └──────────────────┘                    │
│  ┌──────────────────┐  ┌──────────────────┐                    │
│  │ PixelGridGov     │  │ PixelGridStorage │                    │
│  │ - DAO voting     │  │ - Merkle roots   │                    │
│  │ - Upgrades       │  │ - IPFS hashes    │                    │
│  └──────────────────┘  └──────────────────┘                    │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                         STORAGE                                 │
├─────────────────────────────────────────────────────────────────┤
│  On-chain: Ownership, Merkle roots, estado actual               │
│  IPFS/Arweave: Imágenes, histórico completo                    │
│  Indexer: Historial de eventos para queries rápidas            │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 Estructura de Contratos (Rust/Soroban)

```rust
// PixelGridCore - Estructura principal
#[contracttype]
pub struct Pixel {
    pub color: u32,           // Color RGB
    pub owner: Address,       // Dueño permanente
    pub last_modified: u64,   // Timestamp
    pub is_merged: bool,      // Parte de imagen grande
    pub parent_coord: (u32, u32), // Si merged, coord del padre
}

// Chunks para eficiencia (16x16 = 256 pixels por chunk)
#[contracttype]
pub struct Chunk {
    pub pixels: Vec<u32>,     // 256 colores
    pub owners: Map<u8, Address>, // Solo pixels con dueño
    pub modified_bitmap: u128, // Bitmap de modificados
}

// Sistema de Renta (ERC-4907 adaptado)
#[contracttype]
pub struct RentalInfo {
    pub renter: Address,
    pub expires: u64,
    pub price_paid: i128,
    pub owner: Address,
}
```

### 2.3 Costos Estimados (Soroban Mainnet)

| Operación | Costo Estimado |
|-----------|----------------|
| Comprar 1 pixel | ~0.026 XLM (~$0.003) |
| Cambiar imagen | ~0.026 XLM (~$0.003) |
| Alquilar pixel | ~0.05 XLM (~$0.006) |
| Escribir 1 chunk (256 pixels) | ~0.5 XLM (~$0.06) |
| Storage 1 año (1M pixels) | ~$50-200 (TTL renewal) |

### 2.4 Estrategia de Escalabilidad de Datos

**Problema:** 1,000 x 1,000 = 1 millón de píxeles

**Solución híbrida:**

```
┌────────────────────────────────────────────────────────────┐
│  TIER 1: HOT DATA (On-chain Persistent)                    │
│  - Chunks populares (centro del canvas)                    │
│  - TTL: 500,000 ledgers (~30 días)                        │
│  - Auto-renovación con fees                                │
├────────────────────────────────────────────────────────────┤
│  TIER 2: WARM DATA (On-chain con TTL corto)               │
│  - Píxeles menos activos                                   │
│  - TTL: 50,000 ledgers (~3 días)                          │
│  - Se archivan si no se usan                               │
├────────────────────────────────────────────────────────────┤
│  TIER 3: COLD DATA (Off-chain + Merkle)                   │
│  - Histórico completo en IPFS                              │
│  - Solo Merkle root on-chain                               │
│  - Verificación via Merkle proofs                          │
└────────────────────────────────────────────────────────────┘
```

---

## 3. Especificaciones del Canvas

### 3.1 Dimensiones Recomendadas

| Opción | Píxeles | Justificación |
|--------|---------|---------------|
| **MVP (recomendado)** | 200 x 200 = 40,000 | Escaso pero accesible, ~3,906 chunks |
| Fase 2 | 500 x 500 = 250,000 | Expandir si hay demanda |
| Fase 3 | 1,000 x 1,000 = 1M | Full scale como el whitepaper |

### 3.2 Sistema de Chunking

```
Canvas 200x200 dividido en chunks 16x16:
- Total chunks: 13 x 13 = 169 chunks
- Cada chunk = 256 píxeles
- Solo almacenar chunks con al menos 1 pixel vendido
```

### 3.3 Zonas de Precio

```
┌─────────────────────────────────────┐
│ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │  Zona Exterior: 0.5 XLM
│ ░░░░┌─────────────────────┐░░░░░░ │
│ ░░░░│ ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ │░░░░░░ │  Zona Media: 1 XLM
│ ░░░░│ ▓▓▓┌───────────┐▓▓▓ │░░░░░░ │
│ ░░░░│ ▓▓▓│ ███████ │▓▓▓ │░░░░░░ │  Zona Premium (centro): 2-5 XLM
│ ░░░░│ ▓▓▓│ ███████ │▓▓▓ │░░░░░░ │  (precio dinámico por demanda)
│ ░░░░│ ▓▓▓└───────────┘▓▓▓ │░░░░░░ │
│ ░░░░│ ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ │░░░░░░ │
│ ░░░░└─────────────────────┘░░░░░░ │
│ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │
└─────────────────────────────────────┘
```

---

## 4. UX/UI Guidelines

### 4.1 Onboarding sin Fricción

**Objetivo:** < 2 minutos desde landing hasta primer pixel

```
FLUJO DE ONBOARDING:

1. Landing Page
   └── [Explorar Canvas] ← Sin wallet

2. Ver Canvas (solo lectura)
   └── Click en pixel disponible

3. Modal: "¿Quieres comprar este pixel?"
   └── [Conectar con Google/Discord/Email] ← Privy/Dynamic

4. Wallet embebida creada automáticamente
   └── [Comprar XLM con tarjeta] o [Depositar XLM]

5. Confirmar compra (1 click)
   └── ¡Pixel tuyo!

6. Subir imagen/cambiar color
   └── Proceso completado
```

**Stack de onboarding:**
- **Privy** o **Dynamic** para embedded wallets
- **Social login**: Google, Discord, Twitter, Email
- **Gas sponsorship** para primeras transacciones (opcional)
- **Ramp** o **MoonPay** para compra de XLM con fiat

### 4.2 Canvas UI (WebGL)

**Requisitos de rendimiento:**

| Feature | Técnica | Beneficio |
|---------|---------|-----------|
| Zoom/Pan | CSS Transform | GPU acceleration, 10x más rápido |
| Renderizado | WebGL | Soporta 1M+ píxeles |
| Carga inicial | Lazy loading por chunks | Solo cargar viewport visible |
| Updates en vivo | WebSocket | Ver cambios en tiempo real |

**Controles:**
```
DESKTOP:
- Scroll: Zoom in/out (centrado en cursor)
- Click + Drag: Pan
- Click: Seleccionar pixel
- Double-click: Abrir editor

MOBILE:
- Pinch: Zoom
- 1 dedo drag: Pan
- Tap: Seleccionar
- Long press: Abrir editor
```

### 4.3 Gamificación

Inspirado en los mejores proyectos:

| Feature | Descripción | Ejemplo |
|---------|-------------|---------|
| **Leaderboard** | Top owners por # de pixels | "🏆 Top 10 Terratenientes" |
| **Achievements NFT** | Badges on-chain | "Founding Member", "First 100 pixels" |
| **Daily Quests** | Tareas con recompensas | "Cambia 3 pixels hoy → +10 XP" |
| **Pixel Wars** | Eventos temporales | "Conquista zona X en 24h" |
| **Streaks** | Login consecutivo | "7 días seguidos → bonus" |

### 4.4 Accesibilidad (WCAG 2.2 AA)

- Contraste mínimo 4.5:1
- Navegación completa por teclado
- Alt text para todo el canvas
- Soporte screen readers
- Multi-idioma (ES, EN mínimo)
- Tema high-contrast opcional

---

## 5. Tokenomics y Economía

### 5.1 Moneda Base

**XLM (Lumens)** para todas las transacciones:
- Fees de red ultra-bajos
- Disponible en todos los exchanges
- Integración nativa con Soroban

**USDC (Stellar)** para contratos corporativos:
- Empresas prefieren pagar en USD estable
- Menor volatilidad para presupuestos

### 5.2 Distribución de Ingresos

```
VENTA INICIAL DE PIXEL:
┌─────────────────────────────────────┐
│  85% → Treasury del proyecto        │
│  10% → Fondo de desarrollo          │
│   5% → Early supporters/team        │
└─────────────────────────────────────┘

CAMBIO DE IMAGEN / UPDATE:
┌─────────────────────────────────────┐
│  50% → Burn (deflacionario)         │
│  50% → Treasury de mantenimiento    │
└─────────────────────────────────────┘

MERCADO SECUNDARIO (reventa):
┌─────────────────────────────────────┐
│  95% → Vendedor                     │
│   5% → Protocolo (royalties)        │
└─────────────────────────────────────┘

ALQUILER:
┌─────────────────────────────────────┐
│  90% → Owner del pixel              │
│   5% → Protocolo                    │
│   5% → Treasury de seguros          │
└─────────────────────────────────────┘
```

### 5.3 Precios Sugeridos (MVP)

| Item | Precio | Justificación |
|------|--------|---------------|
| Pixel zona exterior | 0.5 XLM (~$0.06) | Accesible para todos |
| Pixel zona media | 1 XLM (~$0.12) | Estándar |
| Pixel zona premium | 2-5 XLM (~$0.24-0.60) | Demanda/oferta |
| Cambiar imagen | 0.1 XLM (~$0.01) | Anti-spam, casi gratis |
| Alquiler (día) | Definido por owner | Mercado libre |

### 5.4 Token $ASTRO (Fase 3 - Opcional)

Si el proyecto crece, considerar token de governance:

```
$ASTRO Token:
- Governance: Votar sobre reglas del canvas
- Staking: Descuentos en fees
- Rewards: Earn por actividad
- Supply: Fijo, con burn mechanism
```

---

## 6. Roadmap de Desarrollo

### Fase 0: Pre-Launch (Semana 1-2)

```
[ ] Aplicar a Stellar Community Fund ($15K-$150K)
[ ] Setup del repositorio y CI/CD
[ ] Diseño de contratos en papel
[ ] Wireframes de UI
[ ] Discord/Twitter de comunidad
```

### Fase 1: MVP - Testnet (Semana 3-8)

```
SMART CONTRACTS:
[ ] PixelGridCore básico (compra, set color)
[ ] Tests unitarios completos
[ ] Deploy en Stellar Testnet (Futurenet)

FRONTEND:
[ ] Canvas WebGL básico (zoom, pan)
[ ] Integración Freighter wallet
[ ] Página de exploración

INFRA:
[ ] Indexer de eventos
[ ] API para queries
```

### Fase 2: Beta Pública - Testnet (Semana 9-12)

```
SMART CONTRACTS:
[ ] Sistema de chunks optimizado
[ ] Fusión de imágenes (clustering)
[ ] PixelGridRental (alquileres básicos)

FRONTEND:
[ ] Embedded wallets (Privy/Dynamic)
[ ] Social login
[ ] Editor de imágenes in-app
[ ] Mobile responsive

TESTING:
[ ] Auditoría interna con Scout
[ ] Fuzz testing (24h+)
[ ] Beta con 100 usuarios
```

### Fase 3: Mainnet Launch (Semana 13-16)

```
PRE-LAUNCH:
[ ] Auditoría de seguridad externa
[ ] Whitelist de early adopters
[ ] Marketing campaign

LAUNCH:
[ ] Deploy en Stellar Mainnet
[ ] Venta inicial de pixels (Genesis)
[ ] Press release

POST-LAUNCH:
[ ] Monitoreo 24/7
[ ] Bug bounty program
[ ] Community events
```

### Fase 4: Crecimiento (Mes 4-6)

```
FEATURES:
[ ] Marketplace de alquileres completo
[ ] Integración USDC
[ ] Eventos "Pixel Wars"
[ ] Leaderboards y achievements

PARTNERSHIPS:
[ ] DAOs del ecosistema Stellar
[ ] Proyectos Soroban
[ ] Influencers crypto
```

### Fase 5: Madurez (Mes 7-12)

```
GOVERNANCE:
[ ] DAO para decisiones comunitarias
[ ] Sistema de votación on-chain
[ ] Treasury management

EXPANSION:
[ ] Canvas #2, #3 (temas especiales)
[ ] APIs para terceros
[ ] SDK para integraciones
```

---

## 7. Seguridad y Auditoría

### 7.1 Checklist de Seguridad

```
ANTES DE CADA DEPLOY:

[ ] cargo test -- Todos los tests pasan
[ ] cargo clippy -- -D warnings -- Sin warnings
[ ] cargo scout-audit -- Sin issues críticos
[ ] cargo fuzz run -- 24h+ sin crashes

CONTRATOS:
[ ] No unbounded data en Instance Storage
[ ] Todas las funciones públicas tienen require_auth
[ ] Checks-Effects-Interactions en transfers
[ ] TTL configurado correctamente
[ ] Upgrade controlado por multisig

FRONTEND:
[ ] No secrets en código cliente
[ ] Validación de inputs
[ ] Rate limiting
[ ] CORS configurado
```

### 7.2 Vulnerabilidades a Evitar

| Vulnerabilidad | Prevención |
|----------------|------------|
| **Reentrancy** | Checks-Effects-Interactions pattern |
| **Integer overflow** | checked_add, checked_sub |
| **Unbounded storage** | Usar Persistent, no Instance |
| **Auth bypass** | require_auth() en todas las funciones |
| **TTL expiry** | Auto-renewal con treasury funds |

### 7.3 Plan de Auditoría

1. **Auditoría interna** - Scout, Clippy, tests
2. **Fuzz testing** - cargo-fuzz por 48h+
3. **Auditoría externa** - Firma reconocida (Halborn, OtterSec, etc.)
4. **Bug bounty** - Post-launch, rewards en XLM

---

## 8. Marketing y Comunidad

### 8.1 Narrativa Principal

```
"Astro Wall es el Million Dollar Homepage que vive para siempre.
Compra tu pixel por centavos. Cambia tu imagen infinitas veces.
Alquílalo y gana ingresos pasivos. Todo en la velocidad de la luz."
```

### 8.2 Diferenciadores vs Competencia

| Competidor | Astro Wall es mejor porque... |
|------------|-------------------------------|
| Million Dollar Homepage | Cambios ilimitados, blockchain permanente |
| BitPixels | Proyecto activo, fees 1000x más baratos |
| Decentraland | Precio accesible, utilidad inmediata |
| r/place | Ownership permanente, monetizable |

### 8.3 Canales

- **Discord**: Comunidad principal, soporte
- **Twitter/X**: Anuncios, pixel art destacado
- **YouTube**: Tutoriales, timelapse del canvas
- **Reddit**: r/stellar, r/cryptocurrency

### 8.4 Eventos de Lanzamiento

1. **Genesis Mint** - Primeros 1,000 pixels gratis (solo gas)
2. **Founding Members** - NFT badge para early adopters
3. **Pixel Wars Week** - Competencia por zonas
4. **Partner Takeover** - DAOs de Stellar pintan su logo

---

## 9. Presupuesto Estimado

### 9.1 Costos de Desarrollo

| Item | Costo Estimado |
|------|----------------|
| Desarrollo contratos (3 meses) | $15,000 - $30,000 |
| Frontend (3 meses) | $10,000 - $20,000 |
| Diseño UI/UX | $3,000 - $5,000 |
| Auditoría de seguridad | $10,000 - $30,000 |
| Infraestructura (1 año) | $2,000 - $5,000 |
| Marketing inicial | $5,000 - $10,000 |
| **TOTAL** | **$45,000 - $100,000** |

### 9.2 Fuentes de Financiamiento

1. **Stellar Community Fund** - Hasta $150,000 en XLM
2. **Soroban Adoption Fund** - Parte de los $100M disponibles
3. **Venta inicial de pixels** - Reinvertir en desarrollo
4. **Inversión propia/angels** - Si es necesario

---

## 10. Métricas de Éxito

### KPIs Principales

| Métrica | Meta Mes 1 | Meta Mes 6 | Meta Año 1 |
|---------|------------|------------|------------|
| Pixels vendidos | 5,000 | 25,000 | 40,000 (100%) |
| Usuarios únicos | 500 | 5,000 | 20,000 |
| Transacciones diarias | 100 | 500 | 1,000 |
| Alquileres activos | - | 100 | 500 |
| Ingresos (XLM) | 2,500 | 30,000 | 100,000 |

### KPIs de Engagement

- **DAU/MAU ratio** > 20%
- **Retention 30 días** > 40%
- **Promedio pixels/usuario** > 3
- **Tiempo en canvas** > 5 min/sesión

---

## 11. Riesgos y Mitigaciones

| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|------------|
| Bajo interés inicial | Media | Alto | Marketing agresivo, free mint inicial |
| Vulnerabilidad en contratos | Baja | Crítico | Auditorías, bug bounty |
| Soroban tiene bugs | Baja | Alto | Seguir updates de Stellar, tests exhaustivos |
| Competidor en Stellar | Baja | Medio | Moverse rápido, first-mover advantage |
| Bear market cripto | Media | Medio | Precio accesible, no depender de especulación |
| Bots/spam | Alta | Medio | Rate limiting, cooldowns, anti-bot measures |

---

## 12. Próximos Pasos Inmediatos

### Esta Semana

1. **Aplicar a Stellar Community Fund**
   - Preparar propuesta detallada
   - Incluir whitepaper + este plan

2. **Setup del proyecto**
   ```bash
   # Estructura inicial
   astro-wall/
   ├── contracts/           # Soroban contracts (Rust)
   │   ├── pixel-grid-core/
   │   ├── pixel-grid-rental/
   │   └── Cargo.toml
   ├── frontend/            # Next.js app
   │   ├── src/
   │   └── package.json
   ├── docs/               # Documentación
   └── README.md
   ```

3. **Crear comunidad inicial**
   - Discord server
   - Twitter @AstroWallXLM
   - Landing page simple

4. **Primer contrato básico**
   - PixelGridCore con buy_pixel y set_color
   - Tests unitarios
   - Deploy en testnet

---

## Fuentes y Referencias

### Proyectos Analizados
- The Million Dollar Homepage (2005)
- BitPixels - bitpixels.io
- Bitmap (Bitcoin Ordinals)
- Decentraland / The Sandbox
- Reddit r/place
- CryptoPunks

### Documentación Técnica
- Soroban Docs: soroban.stellar.org
- Stellar Developers: developers.stellar.org
- Stellar Community Fund: communityfund.stellar.org

### Mejores Prácticas
- OpenZeppelin Stellar Contracts
- ERC-4907 (Rentable NFTs)
- WCAG 2.2 Guidelines

---

*Documento generado: Diciembre 2025*
*Versión: 1.0*
*Proyecto: Astro Wall en Stellar/Soroban*
