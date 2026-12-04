class Responsive {
    constructor() {
        this.init();
    }


    init() {
        window.addEventListener("resize", () => {

            const width = document.documentElement.clientWidth;

            if(width <= 1000) {
                document.getElementById("bodytag").classList.add("mobilewidth");
            }else{
                document.getElementById("bodytag").classList.remove("mobilewidth");
            }
        });
    }

}
export default Responsive