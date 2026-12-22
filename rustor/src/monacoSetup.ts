import './monacoEnvironment'
import * as monaco from 'monaco-editor'
import { loader } from '@monaco-editor/react'
import { configureLanguageDetection } from './utils/language'

loader.config({ monaco })
configureLanguageDetection(monaco.languages.getLanguages())
