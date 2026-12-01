import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Checkbox, Select, Slider, Switch, TextArea, TextField } from '..'

afterEach(cleanup)

describe('TextField', () => {
  it('labels the input and describes it with the hint', () => {
    render(<TextField label="Title" hint="Shown in your library" />)
    const input = screen.getByLabelText('Title')
    expect(input).toHaveAccessibleDescription('Shown in your library')
    expect(input).not.toHaveAttribute('aria-invalid')
  })

  it('marks errors with text and aria-invalid, not color alone', () => {
    render(<TextField label="Tempo" hint="BPM" error="Enter a number from 40 to 240" />)
    const input = screen.getByLabelText('Tempo')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('BPM Enter a number from 40 to 240')
  })

  it('passes input props through and reports changes', async () => {
    const onChange = vi.fn()
    render(<TextField label="Title" onChange={onChange} />)
    await userEvent.type(screen.getByLabelText('Title'), 'ab')
    expect(onChange).toHaveBeenCalledTimes(2)
  })
})

describe('TextArea and Select', () => {
  it('render labelled controls', () => {
    render(
      <>
        <TextArea label="Notes" />
        <Select label="Key" defaultValue="a">
          <option value="a">A minor</option>
          <option value="c">C major</option>
        </Select>
      </>,
    )
    expect(screen.getByRole('textbox', { name: 'Notes' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Key' })).toHaveValue('a')
  })
})

describe('Checkbox and Switch', () => {
  it('toggle by clicking the label', async () => {
    render(
      <>
        <Checkbox label="Quantize" />
        <Switch label="Metronome" />
      </>,
    )
    await userEvent.click(screen.getByText('Quantize'))
    await userEvent.click(screen.getByText('Metronome'))
    expect(screen.getByRole('checkbox', { name: 'Quantize' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Metronome' })).toBeChecked()
  })
})

describe('Slider', () => {
  it('is a labelled range with a value readout', () => {
    render(<Slider label="Tempo" min={40} max={240} defaultValue={120} valueLabel="120 BPM" />)
    expect(screen.getByRole('slider', { name: 'Tempo' })).toHaveValue('120')
    expect(screen.getByText('120 BPM')).toBeInTheDocument()
  })
})
