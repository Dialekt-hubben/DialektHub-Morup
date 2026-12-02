import styles from "../page.module.css";
import Pagination from "../../components/Pagination";
import AdminTable from "@/components/Admin/AdminTable";
import SearchField from "@/components/Searchfield";
import { GetAllDialectwords } from "@/actions/dialectwords";
import { getAdminSession } from "@/lib/auth";
// import { generateS3bite64data, generateS3Urls } from "@/actions/soundfileUrl";

type Params = {
    searchParams: Promise<{
        query?: string;
        page?: string;
    }>;
};

export default async function AdminView({ searchParams }: Params) {
    await getAdminSession();

    const { query = "", page = "1" } = await searchParams;
    const res = await GetAllDialectwords({
        query,
        page: +page,
        pageSize: 10,
    });
    const totalPages = Math.ceil(res.totalResults / 10);

    return (
        <main>
            <div className={styles.tableContainerWrapper}>
                <div>
                    <div className={styles.tableContainer}>
                        <SearchField />
                        <Pagination page={+page} totalPages={totalPages} />
                        <AdminTable
                            tableData={res.rawData}
                        />
                    </div>
                    <Pagination page={+page} totalPages={totalPages} />
                </div>
            </div>
        </main>
    );
}
