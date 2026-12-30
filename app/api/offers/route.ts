import {handleApi} from '../../../server/runtime.ts'

export async function GET(request:Request){
 return handleApi(request)
}
