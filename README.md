# Astro Wall

**La Primera Valla Publicitaria Descentralizada en Stellar/Soroban**

> Compra tu pixel por centavos. Cambia tu imagen infinitas veces. Alquílalo y gana ingresos pasivos. Todo en la velocidad de la luz.

---

## ¿Qué es Astro Wall?

Astro Wall es un lienzo digital descentralizado de 200x200 píxeles (40,000 NFTs) donde puedes:

- **Comprar** píxeles a precios accesibles (desde 0.5 XLM)
- **Personalizar** tu espacio con imágenes y enlaces
- **Fusionar** píxeles contiguos para crear vallas publicitarias grandes
- **Alquilar** tus píxeles a terceros y generar ingresos pasivos
- **Participar** en la gobernanza de la comunidad

Construido en **Stellar/Soroban** para aprovechar:
- ⚡ Transacciones en 3-5 segundos
- 💰 Fees de ~$0.003 por operación
- 🌍 Red global y establecida

## Estructura del Proyecto

```
astro-wall/
├── contracts/               # Smart contracts en Rust (Soroban)
│   ├── pixel-grid-core/     # Contrato principal de píxeles
│   ├── pixel-grid-rental/   # Sistema de alquiler
│   └── Cargo.toml           # Workspace configuration
├── frontend/                # Aplicación web (Next.js)
├── PLAN_COMPLETO.md         # Plan detallado de desarrollo
└── README.md
```

## Quick Start

### Requisitos

- [Rust](https://rustup.rs/) (1.70+)
- [Soroban CLI](https://soroban.stellar.org/docs/getting-started/setup)
- [Node.js](https://nodejs.org/) (18+)

### Instalación

```bash
# Clonar el repositorio
git clone https://github.com/tu-usuario/astro-wall.git
cd astro-wall

# Instalar Soroban CLI
cargo install --locked soroban-cli

# Compilar contratos
cd contracts
cargo build --release --target wasm32-unknown-unknown
```

### Testing

```bash
cd contracts
cargo test
```

### Deploy en Testnet

```bash
# Configurar identidad
soroban config identity generate alice

# Deploy PixelGridCore
soroban contract deploy \
  --wasm target/wasm32-unknown-unknown/release/pixel_grid_core.wasm \
  --source alice \
  --network testnet

# Inicializar
soroban contract invoke \
  --id <CONTRACT_ID> \
  --source alice \
  --network testnet \
  -- \
  initialize \
  --admin $(soroban config identity address alice) \
  --width 200 \
  --height 200 \
  --base_price 1000000
```

## Arquitectura

### Smart Contracts

1. **PixelGridCore** - Contrato principal
   - Compra de píxeles
   - Cambio de color/imagen
   - Fusión de píxeles contiguos
   - Sistema de chunks para eficiencia

2. **PixelGridRental** - Sistema de alquiler
   - Listado de píxeles para renta
   - Alquiler con duración configurable
   - Expiración automática
   - Sistema de disputas

### Modelo de Datos

```rust
// Pixel individual
struct Pixel {
    color: u32,           // RGB
    owner: Address,       // Dueño
    last_modified: u64,   // Timestamp
    is_merged: bool,      // Parte de imagen grande
    image_hash: BytesN<32>, // IPFS hash
    link_url: Symbol,     // URL de publicidad
}

// Alquiler
struct RentalInfo {
    renter: Address,
    owner: Address,
    expires: u64,         // Auto-expiración
    amount_paid: i128,
}
```

## Roadmap

- [x] **Fase 0**: Investigación y plan
- [ ] **Fase 1**: MVP en Testnet
- [ ] **Fase 2**: Beta pública
- [ ] **Fase 3**: Mainnet launch
- [ ] **Fase 4**: Sistema de alquiler
- [ ] **Fase 5**: DAO y gobernanza

Ver [PLAN_COMPLETO.md](./PLAN_COMPLETO.md) para detalles.

## Tokenomics

| Operación | Costo |
|-----------|-------|
| Comprar pixel (zona exterior) | 0.5 XLM |
| Comprar pixel (centro) | 2-5 XLM |
| Cambiar imagen | 0.1 XLM |
| Alquilar | Definido por owner |

**Distribución de fees:**
- 85% → Treasury
- 10% → Desarrollo
- 5% → Protocolo

## Contribuir

1. Fork el repositorio
2. Crea una rama (`git checkout -b feature/nueva-feature`)
3. Commit tus cambios (`git commit -m 'Agregar nueva feature'`)
4. Push a la rama (`git push origin feature/nueva-feature`)
5. Abre un Pull Request

## Licencia

MIT License - ver [LICENSE](./LICENSE)

## Enlaces

- 📖 [Documentación de Soroban](https://soroban.stellar.org/)
- 🌐 [Stellar Community Fund](https://communityfund.stellar.org/)
- 💬 [Discord](#) (próximamente)
- 🐦 [Twitter](#) (próximamente)

---

*Construido con ❤️ en la red Stellar*
