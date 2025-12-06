# Astro Wall - Roadmap de Escalabilidad y Tokenomics

> **MANTRA**: Escalable, Robusto, Modular, Fluido
> Este documento define las bases para escalar Astro Wall desde un canvas de pixels
> hacia un ecosistema completo de real estate digital y potencial metaverso.

---

## Tabla de Contenidos

1. [Visión a Largo Plazo](#visión-a-largo-plazo)
2. [Estructura de Fees (Tokenomics)](#estructura-de-fees-tokenomics)
3. [Arquitectura de Contratos Escalable](#arquitectura-de-contratos-escalable)
4. [Lecciones de Proyectos Exitosos](#lecciones-de-proyectos-exitosos)
5. [Fases de Implementación](#fases-de-implementación)
6. [Especificaciones Técnicas](#especificaciones-técnicas)

---

## Visión a Largo Plazo

### Evolución del Proyecto

```
FASE 1 (Actual)          FASE 2                   FASE 3                    FASE 4
┌─────────────────┐     ┌─────────────────┐      ┌─────────────────┐       ┌─────────────────┐
│  Pixel Canvas   │ ──► │  Pixel NFTs     │ ──►  │  Digital Land   │ ──►   │  Metaverso      │
│  - Compra       │     │  - Trading      │      │  - Parcelas     │       │  - 3D Spaces    │
│  - Colores      │     │  - Royalties    │      │  - Merge/Split  │       │  - Eventos      │
│  - Imágenes     │     │  - Marketplace  │      │  - Construcción │       │  - Economía     │
└─────────────────┘     └─────────────────┘      └─────────────────┘       └─────────────────┘
```

### Por Qué Este Enfoque

| Proyecto | Lección Clave | Aplicación a Astro Wall |
|----------|---------------|-------------------------|
| [Million Dollar Homepage](http://www.milliondollarhomepage.com/) | Simplicidad + escasez = valor | Grid fijo, no expandible |
| [r/place](https://www.fastly.com/blog/reddit-on-building-scaling-rplace) | Rate limiting + comunidad | Cooldowns por usuario |
| [Decentraland](https://docs.decentraland.org/contributor/introduction/architecture/) | Parcelas + governance | Sistema de merge/zonas |
| [The Sandbox](https://financhill.com/blog/investing/the-sandbox-vs-decentraland) | Token nativo + utilidad | Fees en XLM/token propio |
| [Pixels Game](https://gamefipulse.com/2025/08/13/pixels-gamefi-guide-farm-earn-build-in-web3/) | GameFi + comunidad | Gamificación futura |

---

## Estructura de Fees (Tokenomics)

### Modelo de Fees Propuesto

```
┌────────────────────────────────────────────────────────────────┐
│                      FLUJO DE FEES                              │
├────────────────────────────────────────────────────────────────┤
│                                                                 │
│   COMPRA PRIMARIA                                               │
│   └── Precio Base + Multiplicador de Zona                      │
│       ├── 95% → Treasury del Proyecto                          │
│       └── 5%  → Fee de Protocolo                               │
│                                                                 │
│   VENTA SECUNDARIA (Trading)                                    │
│   └── Precio de Venta                                          │
│       ├── 92.5% → Vendedor                                     │
│       ├── 5%    → Royalty al Creador Original (si aplica)      │
│       └── 2.5%  → Fee de Protocolo                             │
│                                                                 │
│   ALQUILER                                                      │
│   └── Precio por Día                                           │
│       ├── 90% → Owner del Pixel                                │
│       └── 10% → Fee de Protocolo                               │
│                                                                 │
│   MERGE/SPLIT (Futuro)                                          │
│   └── Fee Fijo por Operación                                   │
│       └── 100% → Treasury del Proyecto                         │
│                                                                 │
└────────────────────────────────────────────────────────────────┘
```

### Comparación con Industria

| Plataforma | Fee Compra | Fee Venta | Royalties | Fee Alquiler |
|------------|------------|-----------|-----------|--------------|
| OpenSea | 0% | 2.5% | 0-10% (opcional) | N/A |
| Rarible | 0% | 1% | Hasta 50% | N/A |
| Decentraland | 2.5% | 2.5% | 2.5% | Variable |
| **Astro Wall** | 5% | 2.5% | 5% | 10% |

### Justificación de Fees

1. **Fee de Compra (5%)**: Más alto que competidores porque incluye:
   - Almacenamiento on-chain permanente
   - Imagen IPFS incluida
   - Acceso a zonas premium

2. **Fee de Venta (2.5%)**: Competitivo con mercado
   - Incentiva trading activo
   - Genera ingresos recurrentes

3. **Royalties (5%)**: Equilibrado
   - Recompensa creadores originales
   - No tan alto como para disuadir compradores
   - [Enforceable on-chain](https://developers.stellar.org/docs/build/smart-contracts/example-contracts/tokens)

4. **Fee de Alquiler (10%)**: Premium por servicio
   - Gestión de disputas incluida
   - Seguro contra mal uso

---

## Arquitectura de Contratos Escalable

### Arquitectura Modular Propuesta

```
┌─────────────────────────────────────────────────────────────────┐
│                         LAYER 3: APLICACIÓN                      │
├─────────────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐              │
│  │  Marketplace │  │   Rental    │  │   Auction   │  (Futuro)   │
│  │   Contract   │  │  Contract   │  │  Contract   │              │
│  └──────┬───────┘  └──────┬──────┘  └──────┬──────┘              │
├─────────┼─────────────────┼─────────────────┼────────────────────┤
│                         LAYER 2: NFT                             │
├─────────────────────────────────────────────────────────────────┤
│  ┌─────────────────────────────────────────────────────────────┐│
│  │                    Pixel NFT Contract                        ││
│  │  - ERC721-like (SEP-0039 compatible)                        ││
│  │  - Metadata on-chain + IPFS                                 ││
│  │  - Royalties enforced                                       ││
│  │  - Merge/Split capability                                   ││
│  └─────────────────────────────────────────────────────────────┘│
├─────────────────────────────────────────────────────────────────┤
│                         LAYER 1: CORE                            │
├─────────────────────────────────────────────────────────────────┤
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐           │
│  │  Grid Config │  │   Treasury   │  │  Governance  │ (DAO)     │
│  │   Contract   │  │   Contract   │  │   Contract   │           │
│  └──────────────┘  └──────────────┘  └──────────────┘           │
└─────────────────────────────────────────────────────────────────┘
```

### Contratos a Desarrollar

#### 1. Treasury Contract (Nuevo)
```rust
// Gestiona todos los fondos del proyecto
pub trait TreasuryInterface {
    // Recibir fees de cualquier fuente
    fn receive_fee(env: Env, source: Symbol, amount: i128);

    // Distribución automática
    fn distribute(env: Env) -> Result<(), Error>;

    // Retiros (solo governance)
    fn withdraw(env: Env, to: Address, amount: i128);

    // Ver balance
    fn get_balance(env: Env) -> i128;
}
```

#### 2. NFT Contract Mejorado
```rust
// Pixel como NFT con royalties on-chain
pub trait PixelNFTInterface {
    // Mint con royalty info
    fn mint(env: Env, to: Address, x: u32, y: u32, royalty_bps: u32);

    // Transfer con royalty enforcement
    fn transfer_with_royalty(
        env: Env,
        from: Address,
        to: Address,
        token_id: u64,
        sale_price: i128  // Para calcular royalty
    );

    // Merge pixels en estate
    fn merge(env: Env, owner: Address, pixel_ids: Vec<u64>) -> u64;

    // Split estate en pixels
    fn split(env: Env, owner: Address, estate_id: u64) -> Vec<u64>;
}
```

#### 3. Marketplace Contract (Nuevo)
```rust
pub trait MarketplaceInterface {
    // Listar para venta
    fn list(env: Env, seller: Address, token_id: u64, price: i128);

    // Comprar (ejecuta transfer + fees + royalties)
    fn buy(env: Env, buyer: Address, listing_id: u64);

    // Cancelar listing
    fn cancel(env: Env, seller: Address, listing_id: u64);

    // Ofertas
    fn make_offer(env: Env, buyer: Address, token_id: u64, amount: i128);
    fn accept_offer(env: Env, seller: Address, offer_id: u64);
}
```

---

## Lecciones de Proyectos Exitosos

### 1. Million Dollar Homepage (2005)
**Qué hizo bien:**
- Escasez absoluta (1M pixels, nunca más)
- Simplicidad extrema
- Viralidad orgánica

**Qué falló:**
- [Link rot: 342,000 pixels con links muertos](https://lil.law.harvard.edu/blog/2017/07/21/a-million-squandered-the-million-dollar-homepage-as-a-decaying-digital-artifact/)
- Sin posibilidad de actualización
- Centralizado (un servidor)

**Aplicación a Astro Wall:**
- Grid fijo (escasez)
- Links en IPFS (permanencia)
- Descentralizado on-chain

### 2. r/place (Reddit)
**Arquitectura:**
- [180,000 writes/sec capacity](https://www.fastly.com/blog/reddit-on-building-scaling-rplace)
- Redis + WebSocket
- Rate limiting (cooldowns)
- CDN caching

**Aplicación a Astro Wall:**
- Cooldowns para cambios de color
- Caching en Redis (ya implementado)
- Batch updates para eficiencia

### 3. Decentraland
**Arquitectura:**
- [3 capas: Consensus, Content, Real-time](https://docs.decentraland.org/contributor/introduction/architecture/)
- LAND (ERC721) + MANA (ERC20)
- DAO governance
- IPFS para assets

**Aplicación a Astro Wall:**
- Pixel NFT + XLM/Token propio
- Governance futura
- IPFS ya implementado

### 4. The Sandbox
**Tokenomics:**
- SAND token para todo
- LAND limitado (166,464 parcelas)
- Creators Fund

**Aplicación a Astro Wall:**
- Considerar token propio (AST?)
- Fund para creadores
- Límite estricto de grid

---

## Fases de Implementación

### FASE 1: Foundation (Actual → 3 meses)
**Objetivo:** Producción estable con modelo de negocio básico

```
Prioridad CRÍTICA:
├── Implementar pagos reales (XLM)
│   ├── Compra de pixels
│   ├── Cambio de color (fee pequeño)
│   └── Alquiler básico
├── Treasury Contract
│   ├── Recepción de fees
│   └── Balance tracking
└── Eventos on-chain
    ├── PixelPurchased
    ├── ColorChanged
    └── PixelRented

Prioridad ALTA:
├── Frontend producción
│   ├── Transacciones reales
│   └── Historial de pagos
└── Indexer básico
    └── Eventos → Database
```

### FASE 2: NFT & Trading (3-6 meses)
**Objetivo:** Pixels como NFTs tradeable con marketplace

```
Prioridad CRÍTICA:
├── Pixel NFT Contract
│   ├── SEP-0039 compatible
│   ├── Metadata on-chain
│   ├── Royalties enforced
│   └── Transfer events
├── Marketplace Contract
│   ├── Listings
│   ├── Buying
│   └── Offers
└── Fee Distribution
    ├── Royalties automáticos
    └── Protocol fees

Prioridad ALTA:
├── Frontend Marketplace
│   ├── Browse listings
│   ├── My NFTs
│   └── Trading history
└── API pública
    └── NFT metadata endpoint
```

### FASE 3: Estates & Zones (6-12 meses)
**Objetivo:** Merge de pixels, zonas especiales, governance inicial

```
Prioridad CRÍTICA:
├── Merge/Split functionality
│   ├── Combine adjacent pixels
│   ├── Create "estates"
│   └── Premium pricing for estates
├── Zone System
│   ├── Themed areas
│   ├── Community districts
│   └── Special permissions
└── Governance básico
    ├── Voting on fees
    └── Zone proposals

Prioridad ALTA:
├── Estate visualization
│   ├── Combined image rendering
│   └── Estate boundaries
└── Community tools
    └── District management
```

### FASE 4: Metaverse Foundation (12-24 meses)
**Objetivo:** Preparar para 3D/experiencias inmersivas

```
Exploración:
├── 3D representation
│   ├── Pixel → Voxel mapping
│   └── Height/depth from ownership
├── Interactive spaces
│   ├── Click → enter experience
│   └── Mini-games on estates
├── Cross-chain
│   ├── Bridge to other chains
│   └── Multi-chain NFTs
└── Token propio (AST)
    ├── Governance
    ├── Staking
    └── Utility in-platform
```

---

## Especificaciones Técnicas

### Cambios al Contrato Core Actual

```rust
// ===== AGREGAR A pixel-grid-core/src/lib.rs =====

// Nuevas constantes
const PROTOCOL_FEE_BPS: u32 = 250;        // 2.5%
const ROYALTY_BPS: u32 = 500;              // 5%
const MIN_SALE_PRICE: i128 = 1_000_000;    // 0.1 XLM

// Nueva estructura para NFT metadata
#[contracttype]
#[derive(Clone)]
pub struct PixelNFT {
    pub id: u64,
    pub x: u32,
    pub y: u32,
    pub owner: Address,
    pub creator: Address,           // Para royalties
    pub color: u32,
    pub image_hash: Option<BytesN<32>>,
    pub link_url: Option<String>,
    pub created_at: u64,
    pub last_sale_price: i128,      // Para tracking
    pub royalty_bps: u32,           // Royalty del creador
}

// Eventos nuevos
#[contracttype]
#[derive(Clone)]
pub enum Event {
    Purchase { buyer: Address, x: u32, y: u32, price: i128 },
    Sale { seller: Address, buyer: Address, token_id: u64, price: i128 },
    RoyaltyPaid { creator: Address, amount: i128 },
    ProtocolFee { amount: i128 },
}

// Función de compra CON PAGO REAL
pub fn buy_pixel(env: Env, buyer: Address, x: u32, y: u32) -> Result<u64, Error> {
    buyer.require_auth();

    let config = Self::get_config(&env);
    Self::require_not_paused(&config);

    // Calcular precio
    let price = Self::calculate_price(&config, x, y);

    // Verificar que no esté owned
    let pixel_id = Self::get_pixel_id(x, y, config.width);
    if Self::get_pixel(&env, pixel_id).is_some() {
        return Err(Error::AlreadyOwned);
    }

    // TRANSFERIR PAGO
    let xlm_token = Self::get_xlm_token(&env);
    let token_client = token::Client::new(&env, &xlm_token);

    // Fee del protocolo (5% en compra primaria)
    let protocol_fee = (price * 500) / 10000;
    let treasury_amount = price - protocol_fee;

    // Buyer paga al treasury
    token_client.transfer(&buyer, &config.treasury, &treasury_amount);

    // Buyer paga fee al protocolo
    token_client.transfer(&buyer, &config.protocol_wallet, &protocol_fee);

    // Crear NFT
    let nft = PixelNFT {
        id: pixel_id,
        x,
        y,
        owner: buyer.clone(),
        creator: buyer.clone(),  // Primer owner es el creator
        color: DEFAULT_COLOR,
        image_hash: None,
        link_url: None,
        created_at: env.ledger().timestamp(),
        last_sale_price: price,
        royalty_bps: ROYALTY_BPS,
    };

    env.storage().persistent().set(&DataKey::Pixel(pixel_id), &nft);

    // Emit event
    env.events().publish(
        (symbol_short!("purchase"), buyer.clone()),
        (x, y, price)
    );

    Ok(pixel_id)
}

// Función de VENTA SECUNDARIA con royalties
pub fn sell_pixel(
    env: Env,
    seller: Address,
    buyer: Address,
    token_id: u64,
    sale_price: i128
) -> Result<(), Error> {
    seller.require_auth();
    buyer.require_auth();

    let mut nft: PixelNFT = env.storage()
        .persistent()
        .get(&DataKey::Pixel(token_id))
        .ok_or(Error::NotFound)?;

    // Verificar ownership
    if nft.owner != seller {
        return Err(Error::NotOwner);
    }

    // Calcular fees
    let royalty = (sale_price * (nft.royalty_bps as i128)) / 10000;
    let protocol_fee = (sale_price * (PROTOCOL_FEE_BPS as i128)) / 10000;
    let seller_receives = sale_price - royalty - protocol_fee;

    // Transfers
    let xlm_token = Self::get_xlm_token(&env);
    let token_client = token::Client::new(&env, &xlm_token);
    let config = Self::get_config(&env);

    // Buyer paga a seller
    token_client.transfer(&buyer, &seller, &seller_receives);

    // Buyer paga royalty a creator
    if royalty > 0 {
        token_client.transfer(&buyer, &nft.creator, &royalty);
    }

    // Buyer paga protocol fee
    token_client.transfer(&buyer, &config.protocol_wallet, &protocol_fee);

    // Update ownership
    nft.owner = buyer.clone();
    nft.last_sale_price = sale_price;
    env.storage().persistent().set(&DataKey::Pixel(token_id), &nft);

    // Emit events
    env.events().publish(
        (symbol_short!("sale"), seller.clone(), buyer.clone()),
        (token_id, sale_price)
    );

    if royalty > 0 {
        env.events().publish(
            (symbol_short!("royalty"), nft.creator.clone()),
            royalty
        );
    }

    Ok(())
}
```

### Treasury Contract

```rust
// ===== NUEVO: treasury/src/lib.rs =====

#![no_std]
use soroban_sdk::{contract, contractimpl, token, Address, Env, Symbol};

#[contract]
pub struct Treasury;

#[derive(Clone)]
#[contracttype]
pub struct TreasuryConfig {
    pub admin: Address,
    pub xlm_token: Address,
    pub total_received: i128,
    pub total_distributed: i128,
}

#[derive(Clone)]
#[contracttype]
pub enum DataKey {
    Config,
    Balance(Symbol),  // Balance por fuente (purchases, sales, rentals)
}

#[contractimpl]
impl Treasury {
    pub fn initialize(env: Env, admin: Address, xlm_token: Address) {
        let config = TreasuryConfig {
            admin,
            xlm_token,
            total_received: 0,
            total_distributed: 0,
        };
        env.storage().instance().set(&DataKey::Config, &config);
    }

    // Recibir fees (llamado por otros contratos)
    pub fn receive_fee(env: Env, source: Symbol, amount: i128) {
        let mut config: TreasuryConfig = env.storage()
            .instance()
            .get(&DataKey::Config)
            .unwrap();

        config.total_received += amount;
        env.storage().instance().set(&DataKey::Config, &config);

        // Track por fuente
        let key = DataKey::Balance(source.clone());
        let current: i128 = env.storage()
            .persistent()
            .get(&key)
            .unwrap_or(0);
        env.storage().persistent().set(&key, &(current + amount));

        // Emit event
        env.events().publish(
            (symbol_short!("fee_recv"), source),
            amount
        );
    }

    // Ver balance total
    pub fn get_balance(env: Env) -> i128 {
        let config: TreasuryConfig = env.storage()
            .instance()
            .get(&DataKey::Config)
            .unwrap();

        let token_client = token::Client::new(&env, &config.xlm_token);
        token_client.balance(&env.current_contract_address())
    }

    // Withdraw (solo admin, para desarrollo/operaciones)
    pub fn withdraw(env: Env, to: Address, amount: i128) {
        let config: TreasuryConfig = env.storage()
            .instance()
            .get(&DataKey::Config)
            .unwrap();

        config.admin.require_auth();

        let token_client = token::Client::new(&env, &config.xlm_token);
        token_client.transfer(&env.current_contract_address(), &to, &amount);

        env.events().publish(
            (symbol_short!("withdraw"), to),
            amount
        );
    }
}
```

---

## Consideraciones de Seguridad

### Antes de Mainnet

1. **Auditoría de Contratos**
   - Revisión por tercero especializado en Soroban
   - Focus en: reentrancy, overflow, access control

2. **Límites y Circuit Breakers**
   ```rust
   // Límites máximos por transacción
   const MAX_PIXELS_PER_TX: u32 = 100;
   const MAX_MERGE_SIZE: u32 = 100;  // 10x10

   // Pause capability
   pub fn pause(env: Env, admin: Address) { ... }
   pub fn unpause(env: Env, admin: Address) { ... }
   ```

3. **Upgrade Path**
   - Contratos upgradeables (Soroban lo soporta)
   - Migración de datos si es necesario
   - Timelock para upgrades (governance)

---

## Métricas de Éxito

### KPIs por Fase

| Fase | Métrica | Target |
|------|---------|--------|
| 1 | Pixels vendidos | 10,000 |
| 1 | Revenue en fees | 5,000 XLM |
| 1 | Usuarios únicos | 500 |
| 2 | NFTs traded | 1,000 |
| 2 | Volume trading | 50,000 XLM |
| 2 | Royalties pagados | 2,500 XLM |
| 3 | Estates creados | 100 |
| 3 | Zonas temáticas | 5 |
| 4 | DAU | 1,000 |

---

## Referencias y Fuentes

### NFT Standards
- [SEP-0039: NFT Interoperability](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0039.md)
- [Soroban Token Interface](https://developers.stellar.org/docs/tokens/token-interface)
- [ERC-721 vs ERC-1155](https://www.merklescience.com/blog/erc-721-vs-erc-1155-overview-characteristics-and-differences)

### Metaverse Architecture
- [Decentraland Architecture](https://docs.decentraland.org/contributor/introduction/architecture/)
- [Virtual Land NFTs Guide](https://opensea.io/learn/nft/what-are-virtual-land-nfts)
- [Highrise Metaverse Contracts](https://github.com/pocketzworld/highrise-contracts)

### Fee Structures
- [NFT Royalties Best Practices](https://www.bitbond.com/resources/decoding-nft-royalties/)
- [Marketplace Fee Comparison](https://nftpricefloor.com/blog/the-complete-guide-to-nft-costs-fees-free-minting-and-more)

### Scaling Lessons
- [r/place Engineering](https://www.fastly.com/blog/reddit-on-building-scaling-rplace)
- [Million Dollar Homepage Decay](https://lil.law.harvard.edu/blog/2017/07/21/a-million-squandered-the-million-dollar-homepage-as-a-decaying-digital-artifact/)

---

## Próximos Pasos Inmediatos

1. **Esta Semana:**
   - [ ] Revisar este documento con el equipo
   - [ ] Decidir fees finales
   - [ ] Priorizar: ¿Treasury primero o NFT primero?

2. **Próximas 2 Semanas:**
   - [ ] Implementar pagos en contrato core
   - [ ] Crear Treasury contract
   - [ ] Tests con XLM testnet

3. **Próximo Mes:**
   - [ ] Deploy a testnet con pagos reales
   - [ ] Testing con usuarios beta
   - [ ] Documentar API para terceros

---

*Documento creado: Diciembre 2024*
*Última actualización: Auto-generado*
*Versión: 1.0*
