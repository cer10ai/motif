import { Button, Logo, Panel, ThemeToggle } from '@cer10ai/spectrum'
import { products, services, type Product } from './products'

function Listing({ id, title, items, empty }: { id: string; title: string; items: Product[]; empty: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      {items.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ul className="cards">
          {items.map((item) => (
            <li key={item.name}>
              <Panel className="card">
                <h3>{item.name}</h3>
                <p>{item.description}</p>
                <Button href={item.url} variant="secondary">
                  Open {item.name}
                </Button>
              </Panel>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default function App() {
  return (
    <>
      <header className="site-header">
        <Logo />
        <nav aria-label="Primary">
          <a href="#products">Products</a>
          <a href="#services">Services</a>
          <a href="/design/">Design</a>
          <ThemeToggle />
        </nav>
      </header>
      <main>
        <section className="hero" aria-labelledby="hero-title">
          <h1 id="hero-title">Tools for creative work, powered by AI</h1>
          <p>cer10 builds focused products that put AI to work alongside the tools you already use.</p>
          <Button href="#products">Explore products</Button>
        </section>
        <Listing id="products" title="Products" items={products} empty="Products are coming soon." />
        <Listing id="services" title="Services" items={services} empty="Services will be listed here." />
      </main>
      <footer className="site-footer">
        <small>© cer10</small>
      </footer>
    </>
  )
}
