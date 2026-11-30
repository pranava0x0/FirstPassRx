import '@testing-library/jest-dom'
import { configure } from '@testing-library/dom'

// findBy*/waitFor give up after 1 s by default. Guides load lazily, and on a busy machine (the
// push check runs while other sessions work) that was not always enough: different tests failed
// on each run with "Unable to find". A slow load is not a failure; a missing element still is.
configure({ asyncUtilTimeout: 8000 })
