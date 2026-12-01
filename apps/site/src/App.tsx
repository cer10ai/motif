import { Button, Card, HeroBanner, Logo, ThemeToggle } from '@cer10ai/spectrum'
import heroBanner from '@cer10ai/spectrum/brand/marketing/hero-banner.svg'
import { products, services, type Product } from './products'

function Listing({ id, title, items, empty }: { id: string; title: string; items: Product[]; empty: string }) {
  return (
    <Card id={id} title={title} icon={id === 'products' ? 'monitor' : 'settings'}>
      {items.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ul className="listing">
          {items.map((item) => (
            <li key={item.name}>
              <div className="listing-item">
                <h3>{item.name}</h3>
                <p>{item.description}</p>
                <Button href={item.url} variant="secondary">
                  Open {item.name}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export default function App() {
  return (
    <>
      {/* TODO (cer10): Temporary remove header since HeroBanner and Cards cover the main content
      <header className="site-header">
        <Logo />
        <nav aria-label="Primary">
          <a href="#products">Products</a>
          <a href="#services">Services</a>
          <a href="/design/">Design</a>
          <ThemeToggle />
        </nav>
      </header> 
      */}
      <main>
        <HeroBanner
          title="Explore. Discover. Create."
          description="Human creativity. Amplified by intelligence."
          imageSrc={heroBanner}
          imageWidth={1440}
          imageHeight={640}
        />
        <div className="cards">
          <Listing id="products" title="Products" items={products} empty="Products are coming soon." />
          <Listing id="services" title="Services" items={services} empty="Services will be listed here." />
          <Card id="design" title="Design" icon="edit">
            <p>Spectrum is our shared design system: tokens, themes, components and brand assets.</p>
            <Button href="/design/" variant="secondary">Explore Spectrum</Button>
          </Card>
        </div>
      </main>
      <footer className="site-footer">
        <small>© cer10</small>
      </footer>
    </>
  )
}
