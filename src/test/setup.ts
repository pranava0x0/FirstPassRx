import '@testing-library/jest-dom'
import { configure } from '@testing-library/dom'

// findBy*/waitFor give up after 1 s by default. Guides load lazily, and on a busy machine (the
// push check runs while other sessions work) that was not always enough: different tests failed
// on each run with "Unable to find". A slow load is not a failure; a missing element still is.
// Measured 2026-12-22 under a load average of 126 on 12 cores: five tests that take 1-5 s alone (the 30-state
// medication map, the NY/ diabetes guide chunk, App flows that load a guide) ran past 8 s and failed with
// "Unable to find"; none shares state with another, they were only slow.
configure({ asyncUtilTimeout: 30000 })
