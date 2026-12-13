import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
const server = await createServer({
  configFile: false,
  plugins: [{
    name: 'in-memory-ui-fixtures',
    enforce: 'pre',
    load(id) {
      if (id.endsWith('/AuthContext.jsx')) return `
        export const AuthProvider = ({children}) => children
        export const useAuth = () => ({
          user: location.pathname === '/login' ? null : {uid:'demo',email:'demo@example.com'},
          isFirebaseConfigured: true,
          resetPassword: async () => {}
        })`
      if (id.endsWith('/lib/firebase.js')) return 'export const firebaseApp = null, isFirebaseConfigured = false'
      if (id.endsWith('/DataContext.jsx')) return `
        import {defaultAccounts, DEFAULT_CATEGORIES} from '/src/utils/constants'
        export const DataProvider = ({children}) => children
        export const useData = () => ({
          accounts: defaultAccounts('USD').map((a,i)=>({...a,id:String(i)})),
          categories:DEFAULT_CATEGORIES.map((a,i)=>({...a,id:String(i)})),
          currency:'USD',currencies:['USD','NTD'],settings:{budgets:{USD:1800}},debts:[],funds:[],goals:[],recurring:[],
          transactions:[63,120,540,3200].map((amount,i)=>({type:i===3?'income':'expense',categoryId:i===3?'0':String(i+3),date:new Date(),id:String(i),amount,accountId:i===3?'1':'0',currency:'USD'})),
          resetTracker:async()=>{},exportTracker:async()=>({exportedAt:new Date().toISOString()})
        })`
    },
    configureServer(server){
      server.middlewares.use('/small',(_,res)=>{
        res.setHeader('Content-Type','text/html')
        res.end('<style>body{margin:0}iframe{border:0;margin:0 8px}</style><iframe width="375" height="818" src="/login"></iframe><iframe width="390" height="818" src="/"></iframe><iframe width="350" height="818" src="/settings?section=data"></iframe>')
      })
    }
  }, react()],
  server:{port:5234,host:'127.0.0.1',strictPort:true}
})
await server.listen()
server.printUrls()
